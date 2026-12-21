/** Находит обязательный узел, тип которого закреплён в index.html. */
export function element<T extends HTMLElement>(id: string): T {
    const node: HTMLElement | null = document.getElementById(id);
    if (!node) {
        throw new Error('Отсутствует элемент ' + id);
    }
    // Типы проверяются по идентификаторам статической разметки.
    return node as T;
}
