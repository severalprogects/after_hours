const header: RegExp =
    /^\[(развитие|исправление|рефакторинг|тестирование|сопровождение)\]: [а-яё].*\.$/u;

/** Проверяет структуру. Смысл изменения и его причины оценивает автор ревью. */
export function validateCommit(message: string): string[] {
    const lines: string[] = message.trimEnd().split(/\r?\n/u);
    const errors: string[] = [];
    const description: string = lines.slice(2).join(' ');
    if (!header.test(lines[0] ?? '')) {
        errors.push('Нужен заголовок «[тип]: краткое описание.» со строчной буквы.');
    }
    if (lines[1] !== '') {
        errors.push('После заголовка нужна пустая строка.');
    }
    if (!/^Что сделано: .*[а-яё]/iu.test(description) || !description.startsWith('Что сделано: ')) {
        errors.push('Укажите, что сделано и зачем, в абзаце «Что сделано: …».');
    }
    return errors;
}
