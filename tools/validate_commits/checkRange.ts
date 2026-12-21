import { execFileSync } from 'node:child_process';
import { validateCommit } from './validateCommit.ts';

function git(...args: string[]): string {
    return execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
}

const [base, head]: string[] = process.argv.slice(2);
const sha: RegExp = /^[0-9a-f]{40}$/u;
if ((base && !sha.test(base)) || (head && !sha.test(head))) {
    throw new Error('Ожидались полные идентификаторы коммитов.');
}
const target: string = head || 'HEAD';
const range: string = base && !/^0+$/u.test(base) ? base + '..' + target : target;

const commits: string[] = git('rev-list', range).split('\n').filter(Boolean);
for (const id of commits) {
    const message: string = git('show', '-s', '--format=%B', id);
    for (const problem of validateCommit(message)) {
        process.stderr.write(id.slice(0, 8) + ' ' + problem + '\n');
        process.exitCode = 1;
    }
}
process.stdout.write('Проверено сообщений: ' + commits.length + '\n');
