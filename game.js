const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const TILE = 40;
const COLS = canvas.width / TILE;
const ROWS = canvas.height / TILE;

const DIR = {
    UP: { dx: 0, dy: -1, angle: 0 },
    RIGHT: { dx: 1, dy: 0, angle: 90 },
    DOWN: { dx: 0, dy: 1, angle: 180 },
    LEFT: { dx: -1, dy: 0, angle: 270 }
};

const WALL = {
    NONE: 0,
    BRICK: 1,
    STEEL: 2,
    BASE: 3
};

let state = {
    score: 0,
    lives: 3,
    level: 1,
    running: false,
    paused: false,
    gameOver: false
};

let player;
let enemies = [];
let bullets = [];
let walls = [];
let particles = [];
let powerUps = [];
let keys = {};
let lastEnemySpawn = 0;
let enemySpawnInterval = 3000;
let maxEnemies = 4;
let enemiesKilledThisLevel = 0;
let enemiesPerLevel = 8;

class Tank {
    constructor(x, y, color, isPlayer = false) {
        this.x = x;
        this.y = y;
        this.size = TILE - 6;
        this.color = color;
        this.isPlayer = isPlayer;
        this.dir = DIR.UP;
        this.speed = isPlayer ? 2.5 : 1.2;
        this.shootCooldown = 0;
        this.shootDelay = isPlayer ? 18 : 80;
        this.moveTimer = 0;
        this.moveDir = null;
        this.alive = true;
        this.invincible = isPlayer ? 120 : 0;
        this.bulletSpeed = isPlayer ? 7 : 4;
    }

    update() {
        if (!this.alive) return;
        if (this.shootCooldown > 0) this.shootCooldown--;
        if (this.invincible > 0) this.invincible--;

        if (this.isPlayer) {
            this.handlePlayerInput();
        } else {
            this.handleAI();
        }
    }

    handlePlayerInput() {
        let moved = false;
        if (keys['ArrowUp'] || keys['KeyW']) {
            this.tryMove(DIR.UP);
            moved = true;
        } else if (keys['ArrowDown'] || keys['KeyS']) {
            this.tryMove(DIR.DOWN);
            moved = true;
        } else if (keys['ArrowLeft'] || keys['KeyA']) {
            this.tryMove(DIR.LEFT);
            moved = true;
        } else if (keys['ArrowRight'] || keys['KeyD']) {
            this.tryMove(DIR.RIGHT);
            moved = true;
        }

        if ((keys['Space'] || keys['KeyJ']) && this.shootCooldown === 0) {
            this.shoot();
        }
    }

    handleAI() {
        this.moveTimer--;
        if (this.moveTimer <= 0 || !this.moveDir) {
            const dirs = [DIR.UP, DIR.DOWN, DIR.LEFT, DIR.RIGHT];

            const player_p = player;
            if (player_p && Math.random() < 0.3) {
                const dx = player_p.x - this.x;
                const dy = player_p.y - this.y;
                if (Math.abs(dx) > Math.abs(dy)) {
                    this.moveDir = dx > 0 ? DIR.RIGHT : DIR.LEFT;
                } else {
                    this.moveDir = dy > 0 ? DIR.DOWN : DIR.UP;
                }
            } else {
                this.moveDir = dirs[Math.floor(Math.random() * dirs.length)];
            }
            this.moveTimer = 60 + Math.floor(Math.random() * 90);
        }

        if (!this.tryMove(this.moveDir)) {
            this.moveTimer = 0;
        }

        if (this.shootCooldown === 0 && Math.random() < 0.02) {
            this.shoot();
        }
    }

    tryMove(dir) {
        this.dir = dir;
        const newX = this.x + dir.dx * this.speed;
        const newY = this.y + dir.dy * this.speed;

        if (newX < 0 || newY < 0 ||
            newX + this.size > canvas.width ||
            newY + this.size > canvas.height) {
            return false;
        }

        if (this.collidesWithWalls(newX, newY)) return false;
        if (this.collidesWithTanks(newX, newY)) return false;

        this.x = newX;
        this.y = newY;
        return true;
    }

    collidesWithWalls(x, y) {
        for (const w of walls) {
            if (w.type === WALL.NONE) continue;
            if (this.rectOverlap(x, y, this.size, this.size, w.x, w.y, TILE, TILE)) {
                return true;
            }
        }
        return false;
    }

    collidesWithTanks(x, y) {
        const others = [player, ...enemies].filter(t => t && t !== this && t.alive);
        for (const t of others) {
            if (this.rectOverlap(x, y, this.size, this.size, t.x, t.y, t.size, t.size)) {
                return true;
            }
        }
        return false;
    }

    rectOverlap(x1, y1, w1, h1, x2, y2, w2, h2) {
        return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
    }

    shoot() {
        this.shootCooldown = this.shootDelay;
        const cx = this.x + this.size / 2;
        const cy = this.y + this.size / 2;
        const bx = cx + this.dir.dx * (this.size / 2);
        const by = cy + this.dir.dy * (this.size / 2);
        bullets.push(new Bullet(bx, by, this.dir, this.bulletSpeed, this.isPlayer));
    }

    draw() {
        if (!this.alive) return;
        if (this.invincible > 0 && Math.floor(this.invincible / 6) % 2 === 0) return;

        ctx.save();
        ctx.translate(this.x + this.size / 2, this.y + this.size / 2);
        ctx.rotate((this.dir.angle * Math.PI) / 180);

        const s = this.size;
        const halfS = s / 2;

        ctx.fillStyle = this.color;
        ctx.fillRect(-halfS, -halfS + 4, s, s - 8);

        ctx.fillStyle = this.shadeColor(this.color, -20);
        ctx.fillRect(-halfS, -halfS + 4, 4, s - 8);
        ctx.fillRect(halfS - 4, -halfS + 4, 4, s - 8);

        ctx.fillStyle = this.shadeColor(this.color, 20);
        ctx.beginPath();
        ctx.arc(0, 0, halfS * 0.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.shadeColor(this.color, -30);
        ctx.fillRect(-3, -halfS - 4, 6, halfS);

        ctx.fillStyle = '#222';
        for (let i = -halfS + 6; i < halfS - 6; i += 6) {
            ctx.fillRect(-halfS + 1, i, 2, 4);
            ctx.fillRect(halfS - 3, i, 2, 4);
        }

        ctx.restore();
    }

    shadeColor(color, percent) {
        const num = parseInt(color.slice(1), 16);
        const amt = Math.round(2.55 * percent);
        const R = Math.min(255, Math.max(0, (num >> 16) + amt));
        const G = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amt));
        const B = Math.min(255, Math.max(0, (num & 0xff) + amt));
        return '#' + ((R << 16) | (G << 8) | B).toString(16).padStart(6, '0');
    }

    hit() {
        if (this.invincible > 0) return false;
        this.alive = false;
        createExplosion(this.x + this.size / 2, this.y + this.size / 2, this.color);
        return true;
    }
}

class Bullet {
    constructor(x, y, dir, speed, fromPlayer) {
        this.x = x;
        this.y = y;
        this.dir = dir;
        this.speed = speed;
        this.size = 6;
        this.fromPlayer = fromPlayer;
        this.alive = true;
    }

    update() {
        this.x += this.dir.dx * this.speed;
        this.y += this.dir.dy * this.speed;

        if (this.x < 0 || this.y < 0 || this.x > canvas.width || this.y > canvas.height) {
            this.alive = false;
            return;
        }

        for (const w of walls) {
            if (w.type === WALL.NONE) continue;
            if (this.x > w.x && this.x < w.x + TILE && this.y > w.y && this.y < w.y + TILE) {
                if (w.type === WALL.BRICK) {
                    w.type = WALL.NONE;
                    createParticles(w.x + TILE / 2, w.y + TILE / 2, '#c97a3a', 8);
                } else if (w.type === WALL.BASE) {
                    w.type = WALL.NONE;
                    state.gameOver = true;
                    createExplosion(w.x + TILE / 2, w.y + TILE / 2, '#ffd700');
                }
                this.alive = false;
                return;
            }
        }

        const targets = this.fromPlayer ? enemies : [player];
        for (const t of targets) {
            if (!t || !t.alive) continue;
            if (this.x > t.x && this.x < t.x + t.size && this.y > t.y && this.y < t.y + t.size) {
                if (t.hit()) {
                    if (this.fromPlayer) {
                        state.score += 100;
                        enemiesKilledThisLevel++;
                    } else {
                        state.lives--;
                        if (state.lives <= 0) state.gameOver = true;
                    }
                }
                this.alive = false;
                return;
            }
        }
    }

    draw() {
        ctx.fillStyle = this.fromPlayer ? '#ffd700' : '#ff6b6b';
        ctx.shadowColor = this.fromPlayer ? '#ffd700' : '#ff6b6b';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

class Particle {
    constructor(x, y, color, vx, vy, life) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.vx = vx;
        this.vy = vy;
        this.life = life;
        this.maxLife = life;
        this.size = 3 + Math.random() * 3;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.95;
        this.vy *= 0.95;
        this.life--;
    }

    draw() {
        const alpha = this.life / this.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
        ctx.globalAlpha = 1;
    }
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 20; i++) {
        const angle = (Math.PI * 2 * i) / 20;
        const speed = 2 + Math.random() * 3;
        particles.push(new Particle(
            x, y,
            i % 3 === 0 ? '#ffd700' : (i % 2 === 0 ? '#ff6b35' : color),
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            30 + Math.random() * 20
        ));
    }
}

function createParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(
            x, y, color,
            (Math.random() - 0.5) * 4,
            (Math.random() - 0.5) * 4,
            15 + Math.random() * 15
        ));
    }
}

function buildLevel() {
    walls = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            walls.push({ x: c * TILE, y: r * TILE, type: WALL.NONE });
        }
    }

    const layout = generateLayout(state.level);
    for (const [r, c, type] of layout) {
        const wall = walls.find(w => w.x === c * TILE && w.y === r * TILE);
        if (wall) wall.type = type;
    }
}

function generateLayout(level) {
    const layout = [];
    const baseCol = Math.floor(COLS / 2);
    const baseRow = ROWS - 2;

    layout.push([baseRow, baseCol, WALL.BASE]);

    layout.push([baseRow, baseCol - 1, WALL.BRICK]);
    layout.push([baseRow, baseCol + 1, WALL.BRICK]);
    layout.push([baseRow - 1, baseCol - 1, WALL.BRICK]);
    layout.push([baseRow - 1, baseCol, WALL.BRICK]);
    layout.push([baseRow - 1, baseCol + 1, WALL.BRICK]);

    const wallCount = 25 + level * 5;
    for (let i = 0; i < wallCount; i++) {
        const r = 1 + Math.floor(Math.random() * (ROWS - 4));
        const c = Math.floor(Math.random() * COLS);
        if (r === baseRow || (r === baseRow - 1 && Math.abs(c - baseCol) <= 1)) continue;
        if (r < 3 && c >= COLS / 2 - 1 && c <= COLS / 2 + 1) continue;
        layout.push([r, c, Math.random() < 0.8 ? WALL.BRICK : WALL.STEEL]);
    }

    const steelCount = 5 + level * 2;
    for (let i = 0; i < steelCount; i++) {
        const r = 1 + Math.floor(Math.random() * (ROWS - 4));
        const c = Math.floor(Math.random() * COLS);
        if (r === baseRow) continue;
        layout.push([r, c, WALL.STEEL]);
    }

    return layout;
}

function drawWalls() {
    for (const w of walls) {
        if (w.type === WALL.NONE) continue;
        if (w.type === WALL.BRICK) {
            ctx.fillStyle = '#c97a3a';
            ctx.fillRect(w.x, w.y, TILE, TILE);
            ctx.strokeStyle = '#8b4513';
            ctx.lineWidth = 1;
            for (let i = 0; i < 4; i++) {
                const yy = w.y + i * 10;
                const offset = (i % 2) * 10;
                ctx.beginPath();
                ctx.moveTo(w.x, yy);
                ctx.lineTo(w.x + TILE, yy);
                ctx.stroke();
                for (let j = 0; j < 4; j++) {
                    ctx.beginPath();
                    ctx.moveTo(w.x + offset + j * 20, yy);
                    ctx.lineTo(w.x + offset + j * 20, yy + 10);
                    ctx.stroke();
                }
            }
        } else if (w.type === WALL.STEEL) {
            const grad = ctx.createLinearGradient(w.x, w.y, w.x + TILE, w.y + TILE);
            grad.addColorStop(0, '#aaa');
            grad.addColorStop(0.5, '#ddd');
            grad.addColorStop(1, '#888');
            ctx.fillStyle = grad;
            ctx.fillRect(w.x, w.y, TILE, TILE);
            ctx.strokeStyle = '#555';
            ctx.lineWidth = 2;
            ctx.strokeRect(w.x + 1, w.y + 1, TILE - 2, TILE - 2);
            ctx.strokeRect(w.x + 6, w.y + 6, TILE - 12, TILE - 12);
        } else if (w.type === WALL.BASE) {
            ctx.fillStyle = '#ffd700';
            ctx.fillRect(w.x + 4, w.y + 4, TILE - 8, TILE - 8);
            ctx.fillStyle = '#daa520';
            ctx.font = 'bold 24px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('★', w.x + TILE / 2, w.y + TILE / 2);
        }
    }
}

function drawBackground() {
    ctx.fillStyle = '#1a3d1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let i = 0; i < COLS; i++) {
        ctx.beginPath();
        ctx.moveTo(i * TILE, 0);
        ctx.lineTo(i * TILE, canvas.height);
        ctx.stroke();
    }
    for (let i = 0; i < ROWS; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * TILE);
        ctx.lineTo(canvas.width, i * TILE);
        ctx.stroke();
    }
}

function spawnEnemy() {
    if (enemies.filter(e => e.alive).length >= maxEnemies) return;
    if (enemiesKilledThisLevel >= enemiesPerLevel) return;

    const spawns = [
        { x: 0, y: 0 },
        { x: canvas.width / 2 - TILE / 2, y: 0 },
        { x: canvas.width - TILE, y: 0 }
    ];
    const spawn = spawns[Math.floor(Math.random() * spawns.length)];

    for (const t of [player, ...enemies]) {
        if (!t || !t.alive) continue;
        if (Math.abs(t.x - spawn.x) < TILE && Math.abs(t.y - spawn.y) < TILE) return;
    }

    const colors = ['#d63031', '#e17055', '#fdcb6e', '#a29bfe'];
    const e = new Tank(spawn.x + 3, spawn.y + 3, colors[Math.floor(Math.random() * colors.length)]);
    e.speed = 1 + state.level * 0.15;
    e.shootDelay = Math.max(40, 80 - state.level * 5);
    enemies.push(e);
}

function nextLevel() {
    state.level++;
    enemiesKilledThisLevel = 0;
    enemiesPerLevel = 8 + state.level * 2;
    maxEnemies = Math.min(6, 4 + Math.floor(state.level / 2));
    enemies = [];
    bullets = [];
    buildLevel();
    if (player) {
        player.x = canvas.width / 2 - player.size / 2;
        player.y = canvas.height - TILE - player.size - 2;
        player.invincible = 90;
    }
}

function init() {
    state.score = 0;
    state.lives = 3;
    state.level = 1;
    state.gameOver = false;
    state.running = true;
    state.paused = false;
    enemiesKilledThisLevel = 0;
    enemiesPerLevel = 8;
    maxEnemies = 4;

    enemies = [];
    bullets = [];
    particles = [];

    buildLevel();

    player = new Tank(
        canvas.width / 2 - (TILE - 6) / 2,
        canvas.height - TILE - (TILE - 6) - 2,
        '#26de81',
        true
    );

    lastEnemySpawn = performance.now();
    updateHUD();
}

function updateHUD() {
    document.getElementById('score').textContent = state.score;
    document.getElementById('lives').textContent = state.lives;
    document.getElementById('level').textContent = state.level;
}

function loop(timestamp) {
    if (!state.running) return;

    if (!state.paused && !state.gameOver) {
        if (timestamp - lastEnemySpawn > enemySpawnInterval) {
            spawnEnemy();
            lastEnemySpawn = timestamp;
        }

        if (player) player.update();
        enemies = enemies.filter(e => e.alive || particles.some(p => Math.abs(p.x - (e.x + e.size / 2)) < 50));
        for (const e of enemies) e.update();
        for (const b of bullets) b.update();
        bullets = bullets.filter(b => b.alive);
        for (const p of particles) p.update();
        particles = particles.filter(p => p.life > 0);

        if (player && !player.alive && state.lives > 0) {
            respawnPlayer();
        }

        if (enemiesKilledThisLevel >= enemiesPerLevel && enemies.length === 0) {
            nextLevel();
        }

        updateHUD();

        if (state.gameOver) {
            showGameOver();
        }
    }

    drawBackground();
    drawWalls();
    if (player) player.draw();
    for (const e of enemies) e.draw();
    for (const b of bullets) b.draw();
    for (const p of particles) p.draw();

    requestAnimationFrame(loop);
}

function respawnPlayer() {
    player = new Tank(
        canvas.width / 2 - (TILE - 6) / 2,
        canvas.height - TILE - (TILE - 6) - 2,
        '#26de81',
        true
    );
}

function showGameOver() {
    state.running = false;
    document.getElementById('finalScore').textContent = state.score;
    document.getElementById('gameOverTitle').textContent = state.lives > 0 ? '🎉 胜利!' : '💀 游戏结束';
    document.getElementById('gameOverScreen').classList.remove('hidden');
}

function startGame() {
    document.getElementById('startScreen').classList.add('hidden');
    document.getElementById('gameOverScreen').classList.add('hidden');
    init();
    requestAnimationFrame(loop);
}

window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();

    if (e.code === 'KeyP' && state.running && !state.gameOver) {
        state.paused = !state.paused;
        const pauseScreen = document.getElementById('pauseScreen');
        if (state.paused) {
            pauseScreen.classList.remove('hidden');
        } else {
            pauseScreen.classList.add('hidden');
        }
    }

    if (e.code === 'KeyR' && state.running) {
        startGame();
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);
