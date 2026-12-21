#!/usr/bin/env bash
# Запускается из доверенной версии процесса. Токен имеет только права чтения.
set -euo pipefail
repo="repos/$GITHUB_REPOSITORY"

fail() {
    echo "::error::$1" >&2
    exit 1
}

if [[ "$GITHUB_EVENT_NAME" == workflow_dispatch ]]; then
    [[ "$GITHUB_REF" == refs/heads/main && "$PR_NUMBER" =~ ^[1-9][0-9]*$ ]] || fail "Выберите main и укажите номер PR."
    request=$(gh api "$repo/pulls/$PR_NUMBER")
    jq -e '.state == "open" and .base.ref == "main" and .mergeable == true' <<< "$request" >/dev/null || fail "Проверьте состояние PR и конфликты с main."
    head=$(jq -r '.head.sha' <<< "$request")
    base=$(jq -r '.base.sha' <<< "$request")
    [[ "$base" == "$GITHUB_SHA" ]] || fail "Ветка main изменилась. Повторите запуск."
    merge=$(jq -r '.merge_commit_sha' <<< "$request")
    tree=$(gh api "$repo/commits/$merge" --jq '.commit.tree.sha')
    run=$(gh api "$repo/actions/workflows/ci.yml/runs?event=pull_request&head_sha=$head" --jq '.workflow_runs[0] | select(.conclusion == "success") | .id')
    [[ -n "$run" ]] || fail "Не найден успешный CI для текущего PR."
    artifact="candidate-$tree"
    echo "Проверка PR #$PR_NUMBER ($head)" >> "$GITHUB_STEP_SUMMARY"
else
    [[ "$GITHUB_REF" =~ ^refs/tags/v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || fail "Ожидается тег vMAJOR.MINOR.PATCH."
    git merge-base --is-ancestor "$GITHUB_SHA" origin/main || fail "Версия не входит в main."
    ci=$(gh api "$repo/actions/workflows/ci.yml/runs?event=push&branch=main&head_sha=$GITHUB_SHA" --jq '.workflow_runs[0].conclusion')
    [[ "$ci" == success ]] || fail "Дождитесь успешного CI для коммита main."
    tree=$(git rev-parse "$GITHUB_SHA^{tree}")
    artifact="staged-$tree"
    run=$(gh api "$repo/actions/artifacts?name=$artifact" --jq '[.artifacts[] | select(.expired == false and .workflow_run.head_branch == "main")][0].workflow_run.id // empty')
    [[ -n "$run" ]] || fail "Нет проверенной сборки Staging для этого дерева."
    gh api "$repo/actions/runs/$run" | jq -e '.event == "workflow_dispatch" and .path == ".github/workflows/deploy.yml" and .conclusion == "success" and .head_branch == "main"' >/dev/null || fail "Не подтверждено происхождение сборки."
fi

[[ "$tree" =~ ^[0-9a-f]{40}$ && "$run" =~ ^[0-9]+$ ]] || fail "Не удалось определить ревизию."
echo "tree=$tree" >> "$GITHUB_OUTPUT"
echo "run=$run" >> "$GITHUB_OUTPUT"
echo "artifact=$artifact" >> "$GITHUB_OUTPUT"
echo "Дерево $tree, сборка [$run]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$run)." >> "$GITHUB_STEP_SUMMARY"
