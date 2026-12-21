type Brush = CanvasRenderingContext2D;
const GROUND: number = 202;

function sky(c: Brush): void {
    const night: CanvasGradient = c.createLinearGradient(0, 0, 0, 214);
    night.addColorStop(0, '#010725');
    night.addColorStop(0.66, '#172669');
    night.addColorStop(1, '#523ebc');
    c.fillStyle = night;
    c.fillRect(0, 0, 512, GROUND);
    c.fillStyle = '#8a95ea';
    for (let i: number = 0; i < 122; i++) {
        c.fillRect((i * 91) % 509, (i * i * 43) % 127, 1, 1);
    }
    moon(c);
}
function moon(c: Brush): void {
    const halo: CanvasGradient = c.createRadialGradient(390, 48, 6, 390, 48, 67);
    halo.addColorStop(0, '#858dff');
    halo.addColorStop(1, '#333dbe00');
    c.fillStyle = halo;
    c.fillRect(320, 0, 150, 120);
    for (let y: number = -19; y <= 19; y++) {
        const x: number = Math.round(Math.sqrt(19 * 19 - y * y));
        c.fillStyle = '#eff6ff';
        c.fillRect(390 - x, 48 + y, 2 * x + 1, 1);
        c.fillStyle = '#bbcaff';
        if (x > 7) {
            c.fillRect(390 - x + 4, 48 + y, Math.floor((x - 5) * (1 + Math.sin(y * 0.61))), 1);
        }
    }
    for (let i: number = 0; i < 110; i++) {
        c.fillStyle = i % 2 ? '#121f59' : '#172769';
        c.fillRect(
            234 + ((i * 67) % 285),
            Math.round(60 + 13 * Math.sin(i * 31.1) + 0.12 * i),
            5 + (i % 23),
            (i % 4) + 1,
        );
    }
}

function building(c: Brush, x: number, height: number): void {
    const w: number = 9 + (Math.abs(x * 31) % 20);
    const y: number = GROUND - height;
    c.fillStyle = '#040928';
    c.fillRect(x, y, w, height);
    c.fillStyle = '#15205b';
    c.fillRect(x + 1, y + 1, Math.floor(w * 0.7), height);
    c.fillStyle = '#303685';
    c.fillRect(x, y, 1, height);
    if (height > 77) {
        c.fillRect(x + 3, y - 4, w - 7, 4);
        c.fillRect(x + 6, y - 13, 1, 13);
    }
    for (let row: number = 0; row < height - 5; row += 5) {
        for (let col: number = 3; col < w - 2; col += 4) {
            const v: number = Math.sin((x + row) * col * 43.4);
            c.fillStyle =
                v > 0.94 ? '#e2f3ff' : v > 0.67 ? '#819aff' : v > 0.25 ? '#313f91' : '#0a1040';
            c.fillRect(x + col, y + row + 3, 2, 2);
        }
    }
}

function street(c: Brush): void {
    for (let x: number = 0; x < 513; x += 11) {
        const height: number = Math.round(
            (35 + 80 * Math.abs(Math.sin(2.17 * x))) * (x < 227 ? 0.53 : 1),
        );
        building(c, x, height);
    }
    for (let x: number = 170; x < 516; x += 23) {
        building(c, x, 35 + (x % 27));
    }
    c.fillStyle = '#070b29';
    c.fillRect(0, 179, 512, 4);
    c.fillStyle = '#5e7bea';
    c.fillRect(0, 178, 512, 1);
    for (let x: number = 182; x < 513; x += 37) {
        c.fillStyle = '#17193b';
        c.fillRect(x, 183, 4, 19);
        c.fillRect(x + 7, 163, 1, 16);
        c.fillStyle = '#d5f2ff';
        c.fillRect(x + 7, 163, 5, 1);
    }
    stores(c);
}
function stores(c: Brush): void {
    building(c, 474, 168);
    building(c, 495, 151);
    sign(c, 460, '#21ffaf');
    sign(c, 210, '#a383ff');
    c.fillStyle = '#090d24';
    c.fillRect(259, 156, 44, 13);
    c.fillStyle = '#ff9342';
    c.font = '9px Grid,monospace';
    c.fillText('24H', 268, 166);
    c.fillRect(259, 169, 44, 1);
}

function sign(c: Brush, x: number, color: string): void {
    const y: number = x > 400 ? 87 : 124;
    c.shadowBlur = 9;
    c.shadowColor = color;
    c.fillStyle = color;
    c.fillRect(x, y, 16, 48);
    c.shadowBlur = 0;
    c.fillStyle = '#071236';
    c.fillRect(x + 1, y + 1, 14, 46);
    c.fillStyle = color;
    c.font = '10px Grid,monospace';
    for (let i: number = 0; i < 4; i++) {
        c.fillText('CITY'.charAt(i), x + 5, y + 11 + i * 11);
    }
}

function rain(c: Brush): void {
    c.fillStyle = '#050d33';
    c.fillRect(0, GROUND, 512, 288 - GROUND);
    for (let i: number = 0; i < 4950; i++) {
        const y: number = i % 85;
        const x: number = (i * 37 + i * i * 23) % 509;
        c.globalAlpha = 0.55 * (1 - y / 106);
        c.drawImage(c.canvas, x, GROUND - 5 - y, 9, 1, x + (i % 6) - 3, GROUND + y, 9, 1);
    }
    for (let i: number = 0; i < 680; i++) {
        c.globalAlpha = Math.abs(Math.sin(i * 3.93)) * 0.78;
        c.fillStyle = i % 3 === 0 ? '#53e3ff' : i % 3 === 1 ? '#35ffa9' : '#a89aff';
        const x: number = i % 3 === 0 ? 322 : i % 3 === 1 ? 465 : 222;
        c.fillRect(x + Math.round(Math.sin(i * 72) * 13), GROUND + (i % 83), 1 + (i % 8), 1);
    }
    c.globalAlpha = 1;
}

/** Рисует город в сетке 512 × 288 без растяжения готовых иллюстраций. */
export function skyline(canvas: HTMLCanvasElement): void {
    const context: Brush | null = canvas.getContext('2d');
    if (!context) {
        return;
    }
    context.imageSmoothingEnabled = false;
    sky(context);
    street(context);
    rain(context);
}
