import * as PIXI from 'pixi.js';
import { gsap } from 'gsap';
import cookieImg from './assets/cookie.png';
import crumbImg from './assets/brown.png';

const SAVE_KEY = 'cookieClickerSave';

// --- PixiJS アプリケーションのセットアップ ---
const appContainer = document.getElementById('app-container');
const app = new PIXI.Application();

// --- ゲーム変数 ---
let cookies = 0;
let cookiesPerSecond = 0;
let clickPower = 1;
let cookieSprite;
let baseCookieScale;
let crumbTexture;
let isFormattingEnabled = true;

let items = {
    cursor: { name: 'Cursor', base_cps: 0.1, cps: 0.1, cost: 15, count: 0 },
    grandma: { name: 'Grandma', base_cps: 1, cps: 1, cost: 100, count: 0 },
    farm: { name: 'Farm', base_cps: 8, cps: 8, cost: 1100, count: 0 },
    mine: { name: 'Mine', base_cps: 47, cps: 47, cost: 12000, count: 0 },
};

let upgrades = {};

// --- UI要素の取得 ---
const cookieCountElement = document.getElementById('cookie-count');
const cpsCountElement = document.getElementById('cps-count');
const storeContainer = document.getElementById('store-container');
const upgradeContainer = document.getElementById('upgrade-container');

// --- 数値フォーマット関数 ---
const numberSuffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp'];
function formatNumber(num) {
    if (num < 1000) return num.toFixed(1);
    const tier = Math.floor(Math.log10(Math.abs(num)) / 3);
    if (tier >= numberSuffixes.length) return num.toExponential(2);
    const suffix = numberSuffixes[tier];
    const scale = Math.pow(10, tier * 3);
    const scaled = num / scale;
    return scaled.toFixed(2) + suffix;
}

// --- アップグレード定義 ---
function initializeUpgrades() {
    upgrades = {
        reinforcedIndexFinger: {
            name: 'Reinforced Index Finger',
            description: 'Click power is doubled.',
            cost: 500,
            target: 'click',
            effect: { type: 'multiplier', value: 2 },
            purchased: false,
            unlockCondition: () => items.cursor.count >= 1,
            icon: '👆'
        },
        carpalTunnelPrevention: {
            name: 'Carpal Tunnel Prevention Cream',
            description: 'Click power is doubled again.',
            cost: 5000,
            target: 'click',
            effect: { type: 'multiplier', value: 2 },
            purchased: false,
            unlockCondition: () => upgrades.reinforcedIndexFinger.purchased,
            icon: '🧴'
        },
        forSaleGrandmas: {
            name: 'For-Sale Grandmas',
            description: 'Grandmas are twice as efficient.',
            cost: 1000,
            target: 'grandma',
            effect: { type: 'multiplier', value: 2 },
            purchased: false,
            unlockCondition: () => items.grandma.count >= 5,
            icon: '👵'
        },
        steelRollingPins: {
            name: 'Steel Rolling Pins',
            description: 'Grandmas are twice as efficient again.',
            cost: 10000,
            target: 'grandma',
            effect: { type: 'multiplier', value: 2 },
            purchased: false,
            unlockCondition: () => upgrades.forSaleGrandmas.purchased,
            icon: '🥖'
        },
    };
}

// --- セーブ＆ロード ---
function saveGame() {
    const gameState = { cookies, items, upgrades, clickPower };
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(gameState));
        return true;
    } catch (e) {
        console.error('Failed to save game', e);
        return false;
    }
}

function loadGame() {
    try {
        const savedData = localStorage.getItem(SAVE_KEY);
        if (savedData) {
            const gameState = JSON.parse(savedData);
            cookies = gameState.cookies || 0;
            clickPower = gameState.clickPower || 1;
            if (gameState.items) {
                for (const id in items) {
                    if (gameState.items[id]) items[id] = gameState.items[id];
                }
            }
            if (gameState.upgrades) {
                 for (const id in upgrades) {
                    if (gameState.upgrades[id]) upgrades[id] = gameState.upgrades[id];
                }
            }
        }
    } catch (e) {
        console.error('Failed to load game', e);
    }
}

// --- 初期化処理の実行 ---
async function main() {
    initializeUpgrades();
    loadGame();
    await app.init({ width: window.innerWidth, height: window.innerHeight, backgroundColor: 0x1a1a1a, resizeTo: window });
    appContainer.appendChild(app.canvas);
    const textures = await PIXI.Assets.load([cookieImg, crumbImg]);
    setupCookie(textures[cookieImg]);
    setupCrumbs(textures[crumbImg]);
    setupActionButtons();
    app.ticker.add(updateParticles);
    setInterval(cpsLoop, 1000);
    setInterval(saveGame, 10000);
    updateGameState();
}

// --- UIセットアップ ---
function setupCookie(texture) {
    cookieSprite = new PIXI.Sprite(texture);
    cookieSprite.anchor.set(0.5);
    cookieSprite.x = app.screen.width / 3;
    cookieSprite.y = app.screen.height / 2;
    const desiredWidth = 300;
    baseCookieScale = desiredWidth / texture.width;
    cookieSprite.scale.set(baseCookieScale);
    cookieSprite.interactive = true;
    cookieSprite.on('pointerdown', onCookieClick);
    app.stage.addChild(cookieSprite);
}

function setupCrumbs(texture) {
    crumbTexture = texture;
}

function setupActionButtons() {
    const saveButton = document.getElementById('save-button');
    const resetButton = document.getElementById('reset-button');
    const formatButton = document.getElementById('format-toggle-button');

    saveButton.addEventListener('click', () => {
        if (saveGame()) {
            saveButton.textContent = 'Saved!';
            setTimeout(() => { saveButton.textContent = 'Save'; }, 2000);
        }
    });

    resetButton.addEventListener('click', () => {
        if (confirm('すべての進行状況をリセットしてもよろしいですか？この操作は元に戻せません。')) {
            localStorage.removeItem(SAVE_KEY);
            location.reload();
        }
    });

    formatButton.addEventListener('click', () => {
        isFormattingEnabled = !isFormattingEnabled;
        formatButton.textContent = isFormattingEnabled ? 'Raw Numbers' : 'Format Numbers';
        updateGameState();
    });
}

// --- ストアとアップグレードの描画 ---
function renderStore() {
    storeContainer.innerHTML = '';
    for (const id in items) {
        const item = items[id];
        const cost = Math.ceil(item.cost);
        const formattedCost = isFormattingEnabled ? formatNumber(cost) : cost.toLocaleString();
        const itemElement = document.createElement('div');
        itemElement.className = 'store-item';
        itemElement.innerHTML = `
            <div class="info">
                <div class="name">${item.name} (${item.count})</div>
                <div class="cost">Cost: ${formattedCost}</div>
            </div>
            <button class="buy-button" data-item-id="${id}">Buy</button>
        `;
        storeContainer.appendChild(itemElement);
    }
    document.querySelectorAll('.buy-button').forEach(button => {
        button.addEventListener('click', (e) => buyItem(e.currentTarget.dataset.itemId));
    });
}

function renderUpgrades() {
    upgradeContainer.innerHTML = '';
    for (const id in upgrades) {
        const upgrade = upgrades[id];
        if (!upgrade.purchased && upgrade.unlockCondition()) {
            const upgradeElement = document.createElement('div');
            upgradeElement.className = 'upgrade-item';
            if (cookies < upgrade.cost) {
                upgradeElement.classList.add('cannot-afford');
            }
            upgradeElement.textContent = upgrade.icon;
            upgradeElement.addEventListener('click', () => buyUpgrade(id));

            const tooltip = document.createElement('div');
            tooltip.className = 'tooltip';
            const formattedCost = isFormattingEnabled ? formatNumber(upgrade.cost) : upgrade.cost.toLocaleString();
            tooltip.innerHTML = `
                <div class="name">${upgrade.name}</div>
                <div class="description">${upgrade.description}</div>
                <div class="cost">Cost: ${formattedCost}</div>
            `;
            upgradeElement.appendChild(tooltip);
            upgradeContainer.appendChild(upgradeElement);
        }
    }
}

// --- UIの更新 ---
function updateUI() {
    const displayCookies = isFormattingEnabled ? formatNumber(cookies) : Math.floor(cookies).toLocaleString();
    const displayCPS = isFormattingEnabled ? formatNumber(cookiesPerSecond) : cookiesPerSecond.toFixed(1);
    cookieCountElement.textContent = displayCookies;
    cpsCountElement.textContent = displayCPS;

    document.querySelectorAll('.buy-button').forEach(button => {
        const item = items[button.dataset.itemId];
        if(item) button.disabled = cookies < item.cost;
    });

    document.querySelectorAll('.upgrade-item').forEach(el => {
        // This part is implicitly handled by the class 'cannot-afford' during render.
    });
}

// --- ゲーム状態の更新 ---
function updateGameState() {
    // 1. Apply upgrades to items
    for (const id in items) {
        items[id].cps = items[id].base_cps;
    }
    for (const id in upgrades) {
        const upgrade = upgrades[id];
        if (upgrade.purchased && upgrade.target !== 'click') {
            const item = items[upgrade.target];
            if (item) {
                item.cps *= upgrade.effect.value;
            }
        }
    }

    // 2. Recalculate CPS
    cookiesPerSecond = 0;
    for (const id in items) {
        cookiesPerSecond += items[id].cps * items[id].count;
    }

    // 3. Render UI
    renderStore();
    renderUpgrades();
    updateUI();
}

// --- 購入ロジック ---
function buyItem(id) {
    const item = items[id];
    if (cookies >= item.cost) {
        cookies -= item.cost;
        item.count++;
        item.cost *= 1.15;
        updateGameState();
    }
}

function buyUpgrade(id) {
    const upgrade = upgrades[id];
    if (cookies >= upgrade.cost) {
        cookies -= upgrade.cost;
        upgrade.purchased = true;
        if (upgrade.target === 'click') {
            clickPower *= upgrade.effect.value;
        }
        updateGameState();
    }
}

// --- クリックイベント ---
function onCookieClick(event) {
    cookies += clickPower;
    updateUI();
    clickAnimation();
    createParticles(event.global);
    showFloatingText(`+${clickPower}`, event.global);
}

// --- CPS加算ループ (1秒ごと) ---
function cpsLoop() {
    cookies += cookiesPerSecond;
    updateGameState(); // Update UI to reflect changes and check for new upgrades
}

// --- アニメーションとエフェクト ---
function clickAnimation() {
    gsap.killTweensOf(cookieSprite.scale);
    cookieSprite.scale.set(baseCookieScale);
    gsap.to(cookieSprite.scale, {
        x: baseCookieScale * 1.1,
        y: baseCookieScale * 1.1,
        duration: 0.05,
        ease: 'power2.out',
        yoyo: true,
        repeat: 1
    });
}

function showFloatingText(text, position) {
    const style = new PIXI.TextStyle({ fontFamily: 'Arial', fontSize: 36, fontWeight: 'bold', fill: '#ffffff', stroke: { color: '#000000', width: 4, join: 'round' } });
    const textSprite = new PIXI.Text({text, style});
    textSprite.anchor.set(0.5);
    textSprite.x = position.x + (Math.random() - 0.5) * 40;
    textSprite.y = position.y - 40;
    app.stage.addChild(textSprite);
    gsap.to(textSprite, { y: textSprite.y - 100, alpha: 0, duration: 1.5, ease: 'power1.out', onComplete: () => textSprite.destroy() });
}

const particles = [];
function createParticles(position) {
    if (!crumbTexture) return;
    const particleCount = 20;
    const desiredWidth = 4;
    const baseScale = desiredWidth / crumbTexture.width;
    for (let i = 0; i < particleCount; i++) {
        const particle = new PIXI.Sprite(crumbTexture);
        particle.anchor.set(0.5);
        particle.x = position.x;
        particle.y = position.y;
        particle.scale.set(baseScale * (0.75 + Math.random() * 0.5));
        particle.alpha = 1;
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 4;
        particle.vx = Math.cos(angle) * speed;
        particle.vy = Math.sin(angle) * speed;
        particle.gravity = 0.1;
        particles.push(particle);
        app.stage.addChild(particle);
    }
}

function updateParticles(delta) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        particle.vy += particle.gravity;
        particle.x += particle.vx * delta.deltaTime;
        particle.y += particle.vy * delta.deltaTime;
        particle.alpha -= 0.02 * delta.deltaTime;
        if (particle.alpha <= 0) {
            app.stage.removeChild(particle);
            particles.splice(i, 1);
        }
    }
}

main();