// Main Game Engine, Atmospheric FX, Dynamic Lighting & Jumpscare System

const GAME_SAVE_KEY = 'dark-furnace-save-v1';
const ARCADE_MODES = [
    {
        id: 'meteor',
        achievementId: 'meteor',
        name: 'ОГНЕННЫЙ ДОЖДЬ',
        description: 'На случайные клетки падают метеориты: они оглушают монстра и убивают игрока.',
        controls: 'Подбирайте уголь и камни; удерживайте ЛКМ для прицеливания и отпустите, чтобы бросить. Избегайте меток метеоритов.',
        unlock: 'Попадите бомбой по монстру (уровень 2+).'
    },
    {
        id: 'laser',
        achievementId: 'laser',
        name: 'ЛАЗЕР',
        description: 'Монстр периодически стреляет сквозь стены смертельным лазером.',
        controls: 'Подбирайте уголь и камни; удерживайте ЛКМ для прицеливания и отпустите, чтобы бросить. Уворачивайтесь от лазера.',
        unlock: 'Попадите предметом по монстру сквозь хрупкую стену (уровень 2+).'
    },
    {
        id: 'ak47',
        achievementId: 'ak47',
        name: 'АК-47',
        description: 'Стреляйте ЛКМ; каждое попадание оглушает монстра на 1 секунду.',
        controls: 'Удерживайте ЛКМ для стрельбы. Камни и бомбы недоступны; уголь сдаётся у печи и не бросается.',
        unlock: 'Пройдите уровень 5.'
    },
    {
        id: 'grenade',
        achievementId: 'grenade',
        name: 'ГРАНАТОМЁТ',
        description: 'Стреляйте бомбами из гранатомёта с помощью ЛКМ.',
        controls: 'Нажимайте ЛКМ, чтобы стрелять бомбами. Камни и бомбы-предметы недоступны; уголь сдаётся у печи и не бросается.',
        unlock: 'Пройдите уровень 6.'
    },
    {
        id: 'portals',
        achievementId: 'portals',
        name: 'ПОРТАЛЫ',
        description: 'ЛКМ поставьте два портала; они будут перемещать вас друг к другу.',
        controls: 'Нажмите ЛКМ на двух свободных клетках для порталов. Камни и бомбы недоступны; уголь сдаётся у печи и не бросается.',
        unlock: 'Пять раз пройдите через порталы, не используя действия или оружие.'
    }
];
const ARCADE_LEFT_CLICK_MODES = new Set(['ak47', 'grenade', 'portals']);
const ROOM_COLORS = {
    coal: '#65472c',
    stone: '#506b7a',
    bomb: '#9a4933',
    upgrade: '#84702d',
    stamina: '#247b87',
    teleport: '#653c86',
    map: '#28683c',
    compass: '#3c874c'
};
const ROOM_FLOOR_COLORS = {
    coal: '#49331f',
    stone: '#394d59',
    bomb: '#6e3524',
    upgrade: '#5e501f',
    stamina: '#194a53',
    teleport: '#492b60',
    map: '#1d4829',
    compass: '#2a5b35'
};
const ROOM_DETAIL_COLORS = {
    coal: '#a6784d',
    stone: '#9ab5c2',
    bomb: '#d77b5d',
    upgrade: '#c4ab55',
    stamina: '#62dbe8',
    teleport: '#a66fca',
    map: '#6eb57b',
    compass: '#82c98a'
};

class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.wrapper = document.getElementById('game-wrapper');
        this.renderScale = 1;
        this.targetFps = 60;
        this.frameBudgetMs = 1000 / 60;
        this.adaptiveFrameSamples = [];
        this.lowPowerMode = false;
        this.lastRenderTime = 0;

        // Lighting offscreen buffer
        this.lightCanvas = document.createElement('canvas');
        this.lightCtx = this.lightCanvas.getContext('2d');

        // Level & Progress
        this.currentLevel = 1;
        this.maxLevel = 6;
        this.coalInFurnace = 0;
        this.coalNeeded = 3;
        this.cutsceneTimeout = null;
        this.highContrastWalls = false;

        // Camera & Screen Shake
        this.camera = { x: 0, y: 0 };
        this.shakeAmount = 0;

        // Input
        this.keys = {};
        this.trapActivationRequested = false;
        this.leverActivationRequested = false;
        this.throwRequested = false;
        this.throwAimActive = false;
        this.throwAimMode = null;
        this.projectiles = [];
        this.droppedItems = [];
        this.arcadeMode = null;
        this.arcadeMouseDown = false;
        this.arcadeShotCooldown = 0;
        this.arcadePortalNoActionCount = 0;
        this.arcadeMeteor = null;
        this.arcadeMeteorCooldown = 0;
        this.arcadeLaser = null;
        this.arcadeLaserCooldown = 0;
        this.arcadeTracers = [];
        this.arcadePortalsPlaced = 0;
        this.trapClaimDuration = 2;
        this.mousePos = { x: 0, y: 0 };
        this.mouseWorldPos = { x: 0, y: 0 };
        this.tutorial = null;
        this.language = 'en';
        this.settingsReturnToPause = false;
        this.difficulty = 'normal';
        this.difficultyChosen = false;

        // Game Entities
        this.maze = null;
        this.player = null;
        this.monster = null;
        this.particleSystem = new ParticleSystem();
        this.particleSystem.lowPerformance = this.lowPowerMode;
        this.particleSystem.maxParticles = this.lowPowerMode ? 140 : 220;

        // State: 'START', 'PLAYING', 'LEVEL_UP', 'JUMPSCARE', 'GAMEOVER', 'VICTORY'
        this.state = 'START';
        this.lastTime = performance.now();

        // Level Evolution Descriptions
        this.levelData = {
            1: {
                title: "УРОВЕНЬ 1: ДРЕМЛЮЩАЯ ТЕНЬ",
                abilityName: "Статуя во мраке",
                abilityDesc: "Монстр смертельно опасен при столкновении. Соберите 3 куска угля и разожгите печь!",
                cols: 17, rows: 17, coal: 3
            },
            2: {
                title: "УРОВЕНЬ 2: ПРОБУЖДЕНИЕ",
                abilityName: "Способность: ХОДИТЬ",
                abilityDesc: "Огонь печи разбудил чудовище! Теперь оно медленно патрулирует темные коридоры. Не попадайтесь ему на глаза!",
                cols: 21, rows: 21, coal: 4
            },
            3: {
                title: "УРОВЕНЬ 3: ИЩЕЙКА",
                abilityName: "Способность: НЮХАТЬ",
                abilityDesc: "Чудовище отрастило чуткий нюх! Оно чувствует ваши следы в воздухе, а запах угля чует через весь лабиринт!",
                cols: 25, rows: 25, coal: 4
            },
            4: {
                title: "УРОВЕНЬ 4: ЯРОСТЬ И СЛУХ",
                abilityName: "Способности: ЧУТКИЙ СЛУХ И РЫВОК",
                abilityDesc: "Монстр слышит спринт, нажатие рычага и подъём автоматических шипов. Если не видит вас, идёт проверить источник звука; завидев, совершает бешеный рывок!",
                cols: 27, rows: 27, coal: 5
            },
            5: {
                title: "УРОВЕНЬ 5: ТЕНЕВОЙ КОШМАР",
                abilityName: "Способность: ТЕЛЕПОРТАЦИЯ",
                abilityDesc: "Монстр перемещается сквозь тени и внезапно появляется в лабиринте. Соберите уголь и найдите выход!",
                cols: 31, rows: 31, coal: 6, upgrades: 1, portals: 5
            },
            6: {
                title: "УРОВЕНЬ 6: ПОСЛЕДНИЙ КОШМАР",
                abilityName: "Способности: ТЕЛЕПОРТАЦИЯ И ПОТУХШИЙ ФАКЕЛ",
                abilityDesc: "Монстр снова может задуть ваш факел. Лабиринт стал огромным: найдите 10 кусков угля и два улучшения рюкзака!",
                cols: 39, rows: 39, coal: 10, upgrades: 2, portals: 6
            }
        };

        this.defaultBindings = {
            moveUp: ['KeyW', 'ArrowUp'],
            moveDown: ['KeyS', 'ArrowDown'],
            moveLeft: ['KeyA', 'ArrowLeft'],
            moveRight: ['KeyD', 'ArrowRight'],
            sprint: ['ShiftLeft', 'ShiftRight'],
            hide: ['ControlLeft', 'ControlRight', 'KeyC'],
            toggleSound: ['KeyM'],
            activateTrap: ['Space'],
            activateLever: ['KeyE'],
            throwItem: ['MouseLeft']
        };
        this.bindings = this.cloneBindings(this.defaultBindings);
        this.soundMuted = false;
        this.progress = {
            unlockedLevel: 1,
            checkpointLevel: 1,
            checkpointCoal: 0,
            finished: false,
            achievements: []
        };
        this.storageWarning = null;
        this.loadGameData();

        this.initDOM();
        this.applySavedSettings();
        this.refreshBindingButtons();
        this.refreshStartButton();
        this.setupEvents();
        this.resize();
    }

    initDOM() {
        this.dom = {
            startModal: document.getElementById('start-modal'),
            levelModal: document.getElementById('level-modal'),
            gameoverModal: document.getElementById('gameover-modal'),
            victoryModal: document.getElementById('victory-modal'),
            jumpscareOverlay: document.getElementById('jumpscare-overlay'),
            startBtn: document.getElementById('start-btn'),
            saveStatus: document.getElementById('save-status'),
            controlsOpenBtn: document.getElementById('controls-open-btn'),
            controlsModal: document.getElementById('controls-modal'),
            controlsCloseBtn: document.getElementById('controls-close-btn'),
            controlsStatus: document.getElementById('controls-status'),
            difficultySelect: document.getElementById('difficulty-select'),
            difficultyDescription: document.getElementById('difficulty-description'),
            difficultyNotice: document.getElementById('difficulty-notice'),
            difficultyModal: document.getElementById('difficulty-modal'),
            difficultyChoices: document.querySelectorAll('[data-difficulty-option]'),
            languageEnBtn: document.getElementById('language-en-btn'),
            languageRuBtn: document.getElementById('language-ru-btn'),
            exitGameBtn: document.getElementById('exit-game-btn'),
            arcadeOpenBtn: document.getElementById('arcade-open-btn'),
            arcadeModal: document.getElementById('arcade-modal'),
            arcadeModeList: document.getElementById('arcade-mode-list'),
            arcadeCloseBtn: document.getElementById('arcade-close-btn'),
            pauseModal: document.getElementById('pause-modal'),
            pauseContinueBtn: document.getElementById('pause-continue-btn'),
            pauseSettingsBtn: document.getElementById('pause-settings-btn'),
            pauseSurrenderBtn: document.getElementById('pause-surrender-btn'),
            tutorialOpenBtn: document.getElementById('tutorial-open-btn'),
            tutorialModal: document.getElementById('tutorial-modal'),
            tutorialCanvas: document.getElementById('tutorial-canvas'),
            tutorialProgress: document.getElementById('tutorial-progress'),
            tutorialStepTitle: document.getElementById('tutorial-step-title'),
            tutorialStepText: document.getElementById('tutorial-step-text'),
            tutorialTask: document.getElementById('tutorial-task'),
            tutorialPrevBtn: document.getElementById('tutorial-prev-btn'),
            tutorialNextBtn: document.getElementById('tutorial-next-btn'),
            tutorialResetBtn: document.getElementById('tutorial-reset-btn'),
            tutorialCloseBtn: document.getElementById('tutorial-close-btn'),
            wallContrastBtns: [
                document.getElementById('wall-contrast-toggle'),
                document.getElementById('gameover-wall-contrast-toggle')
            ],
            levelBtn: document.getElementById('level-btn'),
            restartBtn: document.getElementById('restart-btn'),
            gameoverHomeBtn: document.getElementById('gameover-home-btn'),
            victoryRestartBtn: document.getElementById('victory-restart-btn'),
            optionalLevelBtn: document.getElementById('optional-level-btn'),
            victoryTitle: document.getElementById('victory-title'),
            victorySubtitle: document.getElementById('victory-subtitle'),
            victoryText: document.getElementById('victory-text'),
            endingCutscene: document.getElementById('ending-cutscene'),
            cutsceneCaption: document.getElementById('cutscene-caption'),
            cutsceneScene: document.getElementById('cutscene-scene'),
            cutsceneSkipBtn: document.getElementById('cutscene-skip-btn'),
            soundBtn: document.getElementById('sound-toggle-btn'),
            levelTitle: document.getElementById('hud-level-title'),
            monsterAbility: document.getElementById('hud-monster-ability'),
            coalSlots: document.getElementById('hud-coal-slots'),
            staminaLabel: document.getElementById('hud-stamina-label'),
            staminaFill: document.getElementById('hud-stamina-fill'),
            inventoryText: document.getElementById('hud-inventory-text'),
            fearVignette: document.getElementById('fear-vignette'),
            warningBanner: document.getElementById('warning-banner'),
            stealthBadge: document.getElementById('hud-stealth-badge'),
            stealthText: document.getElementById('hud-stealth-text'),
            levelModalTitle: document.getElementById('modal-level-title'),
            levelModalAbility: document.getElementById('modal-level-ability'),
            levelModalDesc: document.getElementById('modal-level-desc')
        };
    }

    t(text) {
        return window.translateGameText(text, this.language);
    }

    cloneBindings(source) {
        return Object.fromEntries(
            Object.entries(source).map(([action, codes]) => [action, [...codes]])
        );
    }

    isBindableCode(code) {
        return typeof code === 'string' &&
            (/^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Control(Left|Right)|Numpad[0-9]|Space|Enter|Backspace|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|Minus|Equal|Backquote)$/.test(code) ||
            /^Mouse(Left|Right|Middle)$/.test(code));
    }

    loadGameData() {
        try {
            const rawSave = window.localStorage.getItem(GAME_SAVE_KEY);
            if (!rawSave) return;

            const saved = JSON.parse(rawSave);
            if (!saved || saved.version !== 1) return;

            if (Number.isInteger(saved.unlockedLevel)) {
                this.progress.unlockedLevel = Math.max(1, Math.min(this.maxLevel, saved.unlockedLevel));
            }
            if (Number.isInteger(saved.checkpointLevel)) {
                this.progress.checkpointLevel = Math.max(1, Math.min(this.progress.unlockedLevel, saved.checkpointLevel));
            }
            if (this.progress.checkpointLevel !== 6 &&
                Number.isInteger(saved.checkpointCoal) && saved.checkpointCoal >= 0) {
                this.progress.checkpointCoal = Math.min(
                    this.levelData[this.progress.checkpointLevel].coal,
                    saved.checkpointCoal
                );
            }
            this.progress.finished = saved.finished === true;
            if (Array.isArray(saved.achievements)) {
                this.progress.achievements = saved.achievements.filter(id =>
                    ARCADE_MODES.some(mode => mode.achievementId === id)
                );
            }
            this.highContrastWalls = saved.highContrastWalls === true;
            this.soundMuted = saved.soundMuted === true;
            this.language = saved.language === 'ru' ? 'ru' : 'en';
            if (['easy', 'normal', 'hard'].includes(saved.difficulty)) {
                this.difficulty = saved.difficulty;
                this.difficultyChosen = saved.difficultyChosen === true;
            }

            if (saved.bindings && typeof saved.bindings === 'object') {
                const candidate = this.cloneBindings(this.defaultBindings);
                const seenCodes = new Set();
                let valid = true;

                for (const [action, defaults] of Object.entries(this.defaultBindings)) {
                    const codes = saved.bindings[action];
                    if (codes === undefined) {
                        const defaultCode = defaults.find(code => !seenCodes.has(code));
                        if (defaultCode) {
                            candidate[action] = [defaultCode];
                            seenCodes.add(defaultCode);
                            continue;
                        }

                        const fallbackCode = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
                            .map(letter => `Key${letter}`)
                            .find(code => !seenCodes.has(code));
                        if (!fallbackCode) {
                            valid = false;
                            break;
                        }
                        candidate[action] = [fallbackCode];
                        seenCodes.add(fallbackCode);
                        continue;
                    }
                    if (!Array.isArray(codes) || codes.length !== defaults.length ||
                        codes.some(code => !this.isBindableCode(code) || seenCodes.has(code))) {
                        valid = false;
                        break;
                    }
                    codes.forEach(code => seenCodes.add(code));
                    candidate[action] = [...codes];
                }

                if (valid) this.bindings = candidate;
            }
        } catch (error) {
            this.storageWarning = 'Не удалось прочитать сохранение из браузера.';
            console.warn('Не удалось прочитать сохранение игры из браузера.', error);
        }
    }

    saveGameData() {
        const data = {
            version: 1,
            unlockedLevel: this.progress.unlockedLevel,
            checkpointLevel: this.progress.checkpointLevel,
            checkpointCoal: this.progress.checkpointCoal,
            finished: this.progress.finished,
            achievements: this.progress.achievements,
            difficulty: this.difficulty,
            difficultyChosen: this.difficultyChosen,
            highContrastWalls: this.highContrastWalls,
            soundMuted: this.soundMuted,
            language: this.language,
            bindings: this.bindings
        };

        try {
            window.localStorage.setItem(GAME_SAVE_KEY, JSON.stringify(data));
            this.storageWarning = null;
        } catch (error) {
            this.storageWarning = 'Не удалось сохранить прогресс. Проверьте настройки хранения данных браузера.';
            console.warn('Не удалось сохранить прогресс игры в браузере.', error);
            if (this.dom && this.dom.saveStatus) {
                this.dom.saveStatus.textContent = this.storageWarning;
            }
        }
    }

    refreshArcadeModal() {
        this.dom.arcadeModeList.replaceChildren();

        for (const mode of ARCADE_MODES) {
            const unlocked = this.progress.achievements.includes(mode.achievementId);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'arcade-mode-card';
            button.dataset.arcadeMode = mode.id;
            button.disabled = !unlocked;

            const name = document.createElement('span');
            name.className = 'arcade-mode-name';
            name.textContent = this.t(mode.name);

            const description = document.createElement('span');
            description.className = 'arcade-mode-description';
            description.textContent = this.t(mode.description);

            const unlock = document.createElement('span');
            unlock.className = 'arcade-mode-unlock';
            unlock.textContent = `${this.t(unlocked ? 'ОТКРЫТО' : 'ЗАБЛОКИРОВАНО')}: ${this.t(mode.unlock)}`;

            button.append(name, description, unlock);
            this.dom.arcadeModeList.appendChild(button);
        }
    }

    openArcadeModal() {
        this.refreshArcadeModal();
        this.dom.arcadeModal.classList.remove('hidden');
    }

    startArcadeMode(modeId) {
        const mode = ARCADE_MODES.find(candidate => candidate.id === modeId);
        if (!mode || !this.progress.achievements.includes(mode.achievementId)) return;

        window.soundEngine.init();
        window.soundEngine.resume();
        if (window.soundEngine.isMuted !== this.soundMuted) {
            window.soundEngine.toggleMute();
        }
        this.arcadeMode = mode.id;
        this.startGame(2);
    }

    returnToArcadeMenu() {
        window.soundEngine.setChaseIntensity(0);
        this.state = 'START';
        this.arcadeMode = null;
        this.arcadeMouseDown = false;
        this.dom.victoryModal.classList.add('hidden');
        this.dom.arcadeModal.classList.add('hidden');
        this.dom.gameoverModal.classList.add('hidden');
        this.dom.startModal.classList.remove('hidden');
        this.refreshDifficultySettings();
        this.openArcadeModal();
    }

    unlockArcadeMode(achievementId) {
        if (this.currentLevel < 2 && !['ak47', 'grenade'].includes(achievementId)) return;
        if (!ARCADE_MODES.some(mode => mode.achievementId === achievementId) ||
            this.progress.achievements.includes(achievementId)) return;

        this.progress.achievements.push(achievementId);
        this.saveGameData();
        const mode = ARCADE_MODES.find(candidate => candidate.achievementId === achievementId);
        if (this.state === 'PLAYING') {
            this.setWarning(`${this.t('ОТКРЫТА МИНИ-ИГРА')}: ${this.t(mode.name)}!`, 3000);
        }
        if (this.dom.arcadeModal && !this.dom.arcadeModal.classList.contains('hidden')) {
            this.refreshArcadeModal();
        }
    }

    markArcadeAction() {
        this.arcadePortalNoActionCount = 0;
    }

    placeArcadePortal() {
        const gx = Math.floor(this.mouseWorldPos.x / this.maze.tileSize);
        const gy = Math.floor(this.mouseWorldPos.y / this.maze.tileSize);
        if (this.maze.isWall(gx, gy) ||
            Math.hypot(this.player.x - (gx + 0.5) * this.maze.tileSize,
                this.player.y - (gy + 0.5) * this.maze.tileSize) < 64 ||
            Math.hypot(this.monster.x - (gx + 0.5) * this.maze.tileSize,
                this.monster.y - (gy + 0.5) * this.maze.tileSize) < 64) {
            this.setWarning(this.t('ВЫБЕРИТЕ СВОБОДНУЮ КЛЕТКУ ПОЛА ДАЛЬШЕ ОТ ПЕРСОНАЖЕЙ.'), 1800);
            return;
        }

        if (this.maze.teleports.length >= 2) this.maze.teleports = [];
        if (this.maze.teleports.some(portal => portal.x === gx && portal.y === gy)) return;

        const index = this.maze.teleports.length;
        const color = index === 0 ? '#b545ff' : '#00e5ff';
        const name = index === 0 ? 'ФИОЛЕТОВЫЙ ПОРТАЛ' : 'ЛАЗУРНЫЙ ПОРТАЛ';
        const portal = {
            id: index,
            roomId: null,
            x: gx,
            y: gy,
            worldX: (gx + 0.5) * this.maze.tileSize,
            worldY: (gy + 0.5) * this.maze.tileSize,
            targetIndex: index === 0 ? -1 : 0,
            color,
            glow: index === 0 ? '#9400d3' : '#0088cc',
            name,
            pairId: 0
        };
        this.maze.teleports.push(portal);

        if (this.maze.teleports.length === 2) {
            this.maze.teleports[0].targetIndex = 1;
            this.maze.teleports[1].targetIndex = 0;
            this.setWarning(this.t('ПОРТАЛЫ СОЕДИНЕНЫ. ПРОЙДИТЕ ЧЕРЕЗ ЛЮБОЙ ИЗ НИХ.'), 2200);
        } else {
            this.setWarning(this.t('ПЕРВЫЙ ПОРТАЛ УСТАНОВЛЕН. ПОСТАВЬТЕ ВТОРОЙ.'), 1800);
        }
        this.arcadePortalsPlaced = this.maze.teleports.length;
    }

    fireArcadeGrenade() {
        if (this.arcadeShotCooldown > 0) return;
        const direction = this.getArcadeAimDirection();
        this.projectiles.push({
            type: 'bomb',
            x: this.player.x + direction.x * 20,
            y: this.player.y + direction.y * 20,
            vx: direction.x * 430,
            vy: direction.y * 430,
            life: 1.8,
            portalCooldown: 0,
            radius: 10
        });
        this.arcadeShotCooldown = 0.7;
    }

    getArcadeAimDirection() {
        let dx = this.mouseWorldPos.x - this.player.x;
        let dy = this.mouseWorldPos.y - this.player.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1) return { x: Math.cos(this.player.angle), y: Math.sin(this.player.angle) };
        return { x: dx / distance, y: dy / distance };
    }

    fireArcadeRifle() {
        const end = this.getAimRayEnd();
        const dx = end.x - this.player.x;
        const dy = end.y - this.player.y;
        const lengthSquared = dx * dx + dy * dy;
        const projection = lengthSquared > 0
            ? Math.max(0, Math.min(1, ((this.monster.x - this.player.x) * dx +
                (this.monster.y - this.player.y) * dy) / lengthSquared))
            : 0;
        const closestX = this.player.x + dx * projection;
        const closestY = this.player.y + dy * projection;
        this.arcadeTracers.push({
            x1: this.player.x,
            y1: this.player.y,
            x2: end.x,
            y2: end.y,
            expiresAt: performance.now() + 90
        });
        if (Math.hypot(this.monster.x - closestX, this.monster.y - closestY) <= this.monster.radius + 5) {
            this.monster.stun((text, duration) => this.setWarning(text, duration), 1);
        }
        window.soundEngine.playTrapTrigger();
    }

    updateArcadeMode(dt) {
        if (!this.arcadeMode) return;
        this.arcadeShotCooldown = Math.max(0, this.arcadeShotCooldown - dt);
        this.arcadeTracers = this.arcadeTracers.filter(tracer => tracer.expiresAt > performance.now());

        if (this.arcadeMode === 'ak47' && this.arcadeMouseDown && this.arcadeShotCooldown <= 0) {
            this.fireArcadeRifle();
            this.arcadeShotCooldown = 0.16;
        } else if (this.arcadeMode === 'meteor') {
            this.updateArcadeMeteor(dt);
        } else if (this.arcadeMode === 'laser') {
            this.updateArcadeLaser(dt);
        }
    }

    updateArcadeMeteor(dt) {
        if (!this.arcadeMeteor) {
            this.arcadeMeteorCooldown -= dt;
            if (this.arcadeMeteorCooldown > 0) return;

            const floors = [];
            for (let y = 1; y < this.maze.rows - 1; y++) {
                for (let x = 1; x < this.maze.cols - 1; x++) {
                    if (!this.maze.isWall(x, y)) floors.push({ x, y });
                }
            }
            if (floors.length === 0) {
                this.arcadeMeteorCooldown = 2;
                return;
            }
            const target = floors[Math.floor(Math.random() * floors.length)];
            this.arcadeMeteor = {
                x: (target.x + 0.5) * this.maze.tileSize,
                y: (target.y + 0.5) * this.maze.tileSize,
                timer: 0.9
            };
            this.arcadeMeteorCooldown = 2 + Math.random() * 1.5;
            return;
        }

        this.arcadeMeteor.timer -= dt;
        if (this.arcadeMeteor.timer > 0) return;

        const { x, y } = this.arcadeMeteor;
        this.particleSystem.emitLevelExplosion(x, y);
        if (Math.hypot(this.monster.x - x, this.monster.y - y) <= this.maze.tileSize * 1.5) {
            this.monster.stun((text, duration) => this.setWarning(text, duration), 2);
        }
        if (Math.hypot(this.player.x - x, this.player.y - y) <= this.maze.tileSize * 0.55) {
            this.arcadeMeteor = null;
            this.showBombGameOver(this.t('АРКАДА: КОНЕЦ ИГРЫ'), this.t('МЕТЕОРИТ ПОПАЛ В ВАС.'));
            return;
        }
        this.arcadeMeteor = null;
    }

    updateArcadeLaser(dt) {
        if (!this.arcadeLaser) {
            this.arcadeLaserCooldown -= dt;
            if (this.arcadeLaserCooldown > 0 || this.monster.stunTimer > 0) return;

            const dx = this.player.x - this.monster.x;
            const dy = this.player.y - this.monster.y;
            const length = Math.hypot(dx, dy) || 1;
            const range = Math.hypot(this.maze.cols, this.maze.rows) * this.maze.tileSize;
            this.arcadeLaser = {
                x1: this.monster.x,
                y1: this.monster.y,
                x2: this.monster.x + dx / length * range,
                y2: this.monster.y + dy / length * range,
                timer: 0.8,
                firing: false
            };
            this.arcadeLaserCooldown = 4.5;
            return;
        }

        const laser = this.arcadeLaser;
        const shiftX = this.monster.x - laser.x1;
        const shiftY = this.monster.y - laser.y1;
        laser.x1 = this.monster.x;
        laser.y1 = this.monster.y;
        laser.x2 += shiftX;
        laser.y2 += shiftY;

        laser.timer -= dt;
        if (!laser.firing && laser.timer <= 0) {
            const dx = laser.x2 - laser.x1;
            const dy = laser.y2 - laser.y1;
            const lengthSquared = dx * dx + dy * dy;
            const projection = Math.max(0, Math.min(1, ((this.player.x - laser.x1) * dx +
                (this.player.y - laser.y1) * dy) / lengthSquared));
            const closestX = laser.x1 + dx * projection;
            const closestY = laser.y1 + dy * projection;
            laser.firing = true;
            laser.timer = 0.14;
            if (Math.hypot(this.player.x - closestX, this.player.y - closestY) <= this.player.radius + 12) {
                this.showBombGameOver(this.t('АРКАДА: КОНЕЦ ИГРЫ'), this.t('СМЕРТЕЛЬНЫЙ ЛАЗЕР ПОПАЛ В ВАС.'));
                return;
            }
        } else if (laser.firing && laser.timer <= 0) {
            this.arcadeLaser = null;
        }
    }

    renderArcadeEffects(ctx) {
        if (this.arcadeMeteor) {
            const pulse = 0.7 + Math.sin(performance.now() * 0.02) * 0.3;
            const fallProgress = 1 - this.arcadeMeteor.timer / 0.9;
            ctx.save();
            ctx.strokeStyle = `rgba(255, 40, 20, ${pulse})`;
            ctx.fillStyle = 'rgba(255, 30, 0, 0.14)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(this.arcadeMeteor.x, this.arcadeMeteor.y, this.maze.tileSize * 0.42, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.shadowColor = '#ff4a1f';
            ctx.shadowBlur = 18;
            ctx.fillStyle = '#ffb53b';
            ctx.beginPath();
            ctx.arc(
                this.arcadeMeteor.x,
                this.arcadeMeteor.y - (1 - fallProgress) * 110,
                9 + fallProgress * 5,
                0,
                Math.PI * 2
            );
            ctx.fill();
            ctx.restore();
        }

        if (this.arcadeLaser) {
            ctx.save();
            ctx.strokeStyle = this.arcadeLaser.firing ? '#fff1cf' : 'rgba(255, 25, 45, 0.78)';
            ctx.shadowColor = '#ff153d';
            ctx.shadowBlur = this.arcadeLaser.firing ? 22 : 8;
            ctx.lineWidth = this.arcadeLaser.firing ? 8 : 3;
            ctx.setLineDash(this.arcadeLaser.firing ? [] : [12, 8]);
            ctx.beginPath();
            ctx.moveTo(this.arcadeLaser.x1, this.arcadeLaser.y1);
            ctx.lineTo(this.arcadeLaser.x2, this.arcadeLaser.y2);
            ctx.stroke();
            ctx.restore();
        }

        for (const tracer of this.arcadeTracers) {
            ctx.save();
            ctx.strokeStyle = '#ffd36e';
            ctx.shadowColor = '#ff7a28';
            ctx.shadowBlur = 10;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(tracer.x1, tracer.y1);
            ctx.lineTo(tracer.x2, tracer.y2);
            ctx.stroke();
            ctx.restore();
        }
    }

    applySavedSettings() {
        window.applyUILanguage(this.language);
        this.dom.wallContrastBtns.forEach((button) => {
            button.setAttribute('aria-pressed', String(this.highContrastWalls));
            button.textContent = this.t(`КОНТРАСТНЫЕ СТЕНЫ: ${this.highContrastWalls ? 'ВКЛ' : 'ВЫКЛ'}`);
        });
        this.refreshLanguageButton();
        this.refreshDifficultySettings();
        this.refreshHUDBindings();
        this.refreshSoundButton();
    }

    refreshHUDBindings() {
        this.dom.staminaLabel.textContent = `${this.t('ВЫНОСЛИВОСТЬ')} [${this.t(this.keyName(this.bindings.sprint[0]))}]:`;
        this.dom.stealthText.textContent = this.t(`ТЕНЬ [${this.keyName(this.bindings.hide[0])}]: НЕАКТИВНО`);
    }

    refreshSoundButton() {
        const state = this.soundMuted ? '🔇 ЗВУК: ВЫКЛ' : '🔊 ЗВУК: ВКЛ';
        this.dom.soundBtn.textContent = `${this.t(state)} [${this.t(this.keyName(this.bindings.toggleSound[0]))}]`;
    }

    refreshLanguageButton() {
        this.dom.languageEnBtn.setAttribute('aria-pressed', String(this.language === 'en'));
        this.dom.languageRuBtn.setAttribute('aria-pressed', String(this.language === 'ru'));
    }

    refreshDifficultySettings() {
        this.dom.difficultySelect.value = this.difficulty;
        const descriptions = {
            easy: 'Прогресс сохраняется после завершения каждого уровня.',
            normal: 'Обычные правила игры.',
            hard: 'Монстр двигается в 2 раза быстрее, а выносливость тратится в 2 раза быстрее.'
        };
        this.dom.difficultyDescription.textContent = this.t(descriptions[this.difficulty]);
        this.dom.difficultyChoices.forEach((button) => {
            button.setAttribute('aria-pressed', String(button.dataset.difficultyOption === this.difficulty));
        });
        const canChangeDifficulty = this.state === 'START';
        this.dom.difficultySelect.disabled = !canChangeDifficulty;
        this.dom.difficultyNotice.classList.toggle('hidden', canChangeDifficulty);
        this.dom.difficultyNotice.textContent = canChangeDifficulty
            ? ''
            : this.t('Сложность можно изменить только в главном меню.');
    }

    setDifficulty(difficulty) {
        if (!['easy', 'normal', 'hard'].includes(difficulty)) return;
        if (this.state !== 'START') {
            this.refreshDifficultySettings();
            return;
        }

        this.difficulty = difficulty;
        this.refreshDifficultySettings();
        this.saveGameData();
        this.refreshStartButton();
    }

    chooseInitialDifficulty(difficulty) {
        if (!['easy', 'normal', 'hard'].includes(difficulty)) return;
        this.difficulty = difficulty;
        this.difficultyChosen = true;
        this.dom.difficultyModal.classList.add('hidden');
        this.saveGameData();
        this.refreshStartButton();
        this.startFromMenu();
    }

    startFromMenu() {
        this.arcadeMode = null;
        if (this.progress.finished) {
            this.startGame(1);
        } else if (this.difficulty === 'easy') {
            this.startGame(this.progress.checkpointLevel, true);
        } else if (this.progress.checkpointLevel === 6) {
            this.startGame(6, true);
        } else {
            this.startGame(1);
        }
    }

    restartButtonLabel() {
        if (this.arcadeMode) return this.t('ПЕРЕЗАПУСТИТЬ МИНИ-ИГРУ');
        if (this.difficulty === 'easy' && this.progress.checkpointLevel > 1) {
            return `${this.t('ПРОДОЛЖИТЬ УРОВЕНЬ')} ${this.progress.checkpointLevel}`;
        }
        return this.t(this.currentLevel === 6
            ? 'ПРОДОЛЖИТЬ УРОВЕНЬ 6'
            : 'НАЧАТЬ ЗАНОВО С УРОВНЯ 1');
    }

    refreshStartButton() {
        if (this.progress.finished) {
            this.dom.startBtn.textContent = this.t('НАЧАТЬ НОВУЮ ИГРУ');
            this.dom.saveStatus.textContent = this.t('Финальный уровень пройден. Прогресс сохранён в этом браузере.');
        } else if (this.difficulty === 'easy') {
            this.dom.startBtn.textContent = this.progress.checkpointLevel > 1
                ? `${this.t('ПРОДОЛЖИТЬ УРОВЕНЬ')} ${this.progress.checkpointLevel}`
                : this.t('НАЧАТЬ ИГРУ');
            this.dom.saveStatus.textContent = this.t('На лёгкой сложности прогресс сохраняется после каждого уровня.');
        } else if (this.progress.checkpointLevel === 6) {
            this.dom.startBtn.textContent = this.t('ПРОДОЛЖИТЬ: УРОВЕНЬ 6');
            this.dom.saveStatus.textContent = this.t('Сохранён уровень 6. Уголь в печи не сохраняется.');
        } else {
            this.dom.startBtn.textContent = this.t('НАЧАТЬ ИГРУ');
            this.dom.saveStatus.textContent = this.t('Уровни 1–5 начинаются заново. Продолжить можно только с уровня 6.');
        }
        this.refreshLanguageButton();
        if (this.storageWarning) {
            this.dom.saveStatus.textContent = this.t(this.storageWarning);
        }
    }

    keyName(code) {
        const names = {
            ArrowUp: '↑',
            ArrowDown: '↓',
            ArrowLeft: '←',
            ArrowRight: '→',
            ShiftLeft: 'Shift L',
            ShiftRight: 'Shift R',
            ControlLeft: 'Ctrl L',
            ControlRight: 'Ctrl R',
            Space: 'Пробел',
            Enter: 'Enter',
            Backspace: 'Backspace',
            Comma: ',',
            Period: '.',
            Slash: '/',
            Semicolon: ';',
            Quote: "'",
            BracketLeft: '[',
            BracketRight: ']',
            Backslash: '\\',
            Minus: '-',
            Equal: '=',
            Backquote: '`',
            MouseLeft: 'ЛКМ',
            MouseRight: 'ПКМ',
            MouseMiddle: 'Скол М'
        };

        if (names[code]) return names[code];
        if (code.startsWith('Key')) return code.slice(3);
        if (code.startsWith('Digit')) return code.slice(5);
        if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
        return code;
    }

    refreshBindingButtons() {
        this.dom.controlsModal.querySelectorAll('.key-binding').forEach((button) => {
            const action = button.dataset.action;
            const index = Number(button.dataset.index);
            const code = this.bindings[action] && this.bindings[action][index];
            if (!code) return;
            button.textContent = this.t(this.keyName(code));
            button.setAttribute('aria-label', this.t(`Изменить клавишу «${this.keyName(code)}»`));
        });
        this.refreshSoundButton();
        this.refreshHUDBindings();
        this.refreshDifficultySettings();
    }

    beginBindingCapture(button) {
        if (this.bindingCapture) this.bindingCapture.classList.remove('is-capturing');
        this.bindingCapture = button;
        button.classList.add('is-capturing');
        this.dom.controlsStatus.textContent = this.t('Нажмите клавишу для назначения. Esc — отмена.');
    }

    finishBindingCapture(code) {
        if (!this.bindingCapture) return;
        const button = this.bindingCapture;
        const action = button.dataset.action;
        const index = Number(button.dataset.index);
        const conflicts = Object.entries(this.bindings).some(([otherAction, codes]) =>
            codes.includes(code) && (otherAction !== action || codes.indexOf(code) !== index)
        );

        if (conflicts) {
            this.dom.controlsStatus.textContent = this.t(`Клавиша ${this.keyName(code)} уже назначена. Выберите другую.`);
            button.classList.remove('is-capturing');
            this.bindingCapture = null;
            return;
        }

        this.bindings[action][index] = code;
        button.classList.remove('is-capturing');
        this.bindingCapture = null;
        this.refreshBindingButtons();
        this.saveGameData();
        this.dom.controlsStatus.textContent = this.t(`Назначено: ${this.keyName(code)}. Настройки сохранены.`);
    }

    isActionDown(action) {
        return this.bindings[action].some(code => this.keys[code]);
    }

    isAimingWithItem(player, aimMode) {
        return Boolean(
            this.throwAimActive &&
            this.throwAimMode === aimMode &&
            player &&
            this.getAvailableThrowableItems(player).includes(player.selectedItem)
        );
    }

    getPlayerInput(player = this.player, aimMode = 'game') {
        return {
            moveUp: this.isActionDown('moveUp'),
            moveDown: this.isActionDown('moveDown'),
            moveLeft: this.isActionDown('moveLeft'),
            moveRight: this.isActionDown('moveRight'),
            sprint: this.isActionDown('sprint'),
            hide: this.isActionDown('hide'),
            aiming: this.isAimingWithItem(player, aimMode)
        };
    }

    setLanguage(language) {
        this.language = language === 'ru' ? 'ru' : 'en';
        window.applyUILanguage(this.language);
        this.refreshLanguageButton();
        this.refreshStartButton();
        this.dom.wallContrastBtns.forEach((button) => {
            button.textContent = this.t(`КОНТРАСТНЫЕ СТЕНЫ: ${this.highContrastWalls ? 'ВКЛ' : 'ВЫКЛ'}`);
        });
        this.refreshBindingButtons();
        this.refreshSoundButton();
        this.refreshHUDBindings();
        if (this.player) this.updateHUD();
        if (this.tutorial) this.updateTutorialPanel();
        this.saveGameData();
    }

    openSettings() {
        this.settingsReturnToPause = this.state === 'PAUSED';
        if (this.settingsReturnToPause) this.dom.pauseModal.classList.add('hidden');
        this.dom.controlsModal.classList.remove('hidden');
        this.refreshDifficultySettings();
        this.dom.controlsOpenBtn.setAttribute('aria-expanded', 'true');
        this.dom.controlsCloseBtn.focus();
    }

    closeSettings() {
        if (this.bindingCapture) {
            this.bindingCapture.classList.remove('is-capturing');
            this.bindingCapture = null;
        }
        this.dom.controlsModal.classList.add('hidden');
        this.dom.controlsOpenBtn.setAttribute('aria-expanded', 'false');
        if (this.settingsReturnToPause && this.state === 'PAUSED') {
            this.dom.pauseModal.classList.remove('hidden');
            this.dom.pauseContinueBtn.focus();
        } else {
            this.dom.controlsOpenBtn.focus();
        }
        this.settingsReturnToPause = false;
    }

    openPauseMenu() {
        if (this.state !== 'PLAYING') return;
        this.markArcadeAction();
        this.state = 'PAUSED';
        this.keys = {};
        this.dom.pauseModal.classList.remove('hidden');
        this.dom.pauseContinueBtn.focus();
    }

    resumeGame() {
        if (this.state !== 'PAUSED') return;
        this.dom.pauseModal.classList.add('hidden');
        this.state = 'PLAYING';
        this.keys = {};
        this.lastTime = performance.now();
    }

    surrenderGame() {
        if (this.state !== 'PAUSED') return;
        this.dom.pauseModal.classList.add('hidden');
        this.state = 'GAMEOVER';
        window.soundEngine.setChaseIntensity(0);
        const title = 'ВЫ СДАЛИСЬ';
        const description = 'Вы покинули лабиринт.';
        const h2 = this.dom.gameoverModal.querySelector('h2');
        const p = this.dom.gameoverModal.querySelector('p');
        if (h2) h2.textContent = this.t(title);
        if (p) p.textContent = this.t(description);
        this.dom.restartBtn.textContent = this.restartButtonLabel();
        this.dom.gameoverModal.classList.remove('hidden');
    }

    exitGame() {
        window.close();
        window.setTimeout(() => {
            if (!window.closed) {
                this.dom.saveStatus.textContent = this.t('Браузер не разрешил закрыть эту вкладку. Закройте её вручную.');
            }
        }, 50);
    }

    setupEvents() {
        window.addEventListener('resize', () => this.resize());

        window.addEventListener('keydown', (e) => {
            if (e.ctrlKey && e.code === 'KeyW') {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        }, true);

        window.addEventListener('keydown', (e) => {
            if (this.bindingCapture) {
                e.preventDefault();
                if (e.repeat) return;
                if (e.code === 'Escape') {
                    this.bindingCapture.classList.remove('is-capturing');
                    this.bindingCapture = null;
                    this.dom.controlsStatus.textContent = this.t('Назначение отменено.');
                    return;
                }
                if (this.isBindableCode(e.code)) {
                    this.finishBindingCapture(e.code);
                } else {
                    this.dom.controlsStatus.textContent = this.t('Эту клавишу нельзя назначить. Выберите другую.');
                }
                return;
            }

            if (e.code === 'Escape') {
                if (!this.dom.arcadeModal.classList.contains('hidden')) {
                    this.dom.arcadeModal.classList.add('hidden');
                    e.preventDefault();
                    return;
                }
                if (!this.dom.controlsModal.classList.contains('hidden')) {
                    this.closeSettings();
                    e.preventDefault();
                    return;
                }
                if (this.state === 'PLAYING') {
                    this.openPauseMenu();
                    e.preventDefault();
                    return;
                }
                if (this.state === 'PAUSED') {
                    this.resumeGame();
                    e.preventDefault();
                    return;
                }
            }

            this.keys[e.code] = true;
            if (this.state === 'PLAYING' && ![
                ...this.bindings.moveUp,
                ...this.bindings.moveDown,
                ...this.bindings.moveLeft,
                ...this.bindings.moveRight
            ].includes(e.code)) {
                this.markArcadeAction();
            }
            if ((this.state === 'PLAYING' || this.state === 'TUTORIAL') && this.bindings.throwItem.includes(e.code)) {
                e.preventDefault();
                if (!e.repeat) this.throwRequested = true;
            }
            if (this.state === 'PLAYING' && this.bindings.activateTrap.includes(e.code)) {
                e.preventDefault();
                if (!e.repeat) this.trapActivationRequested = true;
            }
            if ((this.state === 'PLAYING' || this.state === 'TUTORIAL') && this.bindings.activateLever.includes(e.code)) {
                e.preventDefault();
                if (!e.repeat) this.leverActivationRequested = true;
            }
            if (this.bindings.toggleSound.includes(e.code)) this.toggleSound();

            const boundCodes = Object.values(this.bindings).flat();
            if (this.bindings.hide.includes(e.code) ||
                (this.state === 'PLAYING' && boundCodes.includes(e.code)) ||
                (e.ctrlKey && boundCodes.includes(e.code))) {
                e.preventDefault();
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });

        window.addEventListener('blur', () => {
            this.keys = {};
            this.throwAimActive = false;
            this.throwAimMode = null;
            this.arcadeMouseDown = false;
        });

        window.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.mousePos.x = (e.clientX - rect.left) * (this.canvas.width / rect.width);
            this.mousePos.y = (e.clientY - rect.top) * (this.canvas.height / rect.height);
        });

        window.addEventListener('mousedown', (e) => {
            if (this.bindingCapture) {
                const mouseCode = e.button === 0 ? 'MouseLeft' : e.button === 1 ? 'MouseMiddle' : e.button === 2 ? 'MouseRight' : null;
                if (mouseCode && this.bindingCapture.dataset.action === 'throwItem') {
                    e.preventDefault();
                    this.finishBindingCapture(mouseCode);
                }
                return;
            }

            if (this.state === 'PLAYING') this.markArcadeAction();
            if (this.state === 'PLAYING' &&
                ARCADE_LEFT_CLICK_MODES.has(this.arcadeMode) &&
                e.button === 0) {
                e.preventDefault();
                this.arcadeMouseDown = true;
                if (this.arcadeMode === 'portals') {
                    this.placeArcadePortal();
                } else if (this.arcadeMode === 'grenade') {
                    this.fireArcadeGrenade();
                } else if (this.arcadeMode === 'ak47') {
                    this.fireArcadeRifle();
                    this.arcadeShotCooldown = 0.16;
                }
                return;
            }

            if (this.state === 'PLAYING' || this.state === 'TUTORIAL') {
                const mouseCode = e.button === 0 ? 'MouseLeft' : e.button === 1 ? 'MouseMiddle' : e.button === 2 ? 'MouseRight' : null;
                if (mouseCode && this.bindings.throwItem.includes(mouseCode)) {
                    if (mouseCode === 'MouseLeft') {
                        const aimMode = this.state === 'TUTORIAL' ? 'tutorial' : 'game';
                        const aimPlayer = aimMode === 'tutorial' ? this.tutorial && this.tutorial.player : this.player;
                        const availableItems = this.getAvailableThrowableItems(aimPlayer);
                        if (availableItems.length > 0) {
                            if (!availableItems.includes(aimPlayer.selectedItem)) {
                                aimPlayer.selectedItem = availableItems[0];
                            }
                            this.throwAimActive = true;
                            this.throwAimMode = aimMode;
                        }
                    } else {
                        this.throwRequested = true;
                    }
                }
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.arcadeMouseDown = false;
            if (e.button !== 0 || !this.throwAimActive) return;
            const shouldThrow = (this.throwAimMode === 'game' && this.state === 'PLAYING') ||
                (this.throwAimMode === 'tutorial' && this.state === 'TUTORIAL');
            this.throwAimActive = false;
            this.throwAimMode = null;
            if (shouldThrow) this.throwRequested = true;
        });

        window.addEventListener('wheel', (e) => {
            if (this.state === 'PLAYING' && e.target === this.canvas) {
                e.preventDefault();
                this.markArcadeAction();
                const changed = this.cycleHeldItem(e.deltaY > 0 ? 1 : -1);
                if (changed && this.throwAimActive) {
                    this.throwAimActive = false;
                    this.throwAimMode = null;
                }
            } else if (this.state === 'TUTORIAL' &&
                e.target === this.dom.tutorialCanvas && this.tutorial) {
                e.preventDefault();
                const changed = this.cycleHeldItem(e.deltaY > 0 ? 1 : -1, this.tutorial.player);
                if (changed && this.throwAimActive) {
                    this.throwAimActive = false;
                    this.throwAimMode = null;
                }
            }
        }, { passive: false });

        window.addEventListener('contextmenu', (e) => {
            if (this.bindingCapture && this.bindingCapture.dataset.action === 'throwItem') {
                e.preventDefault();
            }
        });

        this.dom.startBtn.addEventListener('click', () => {
            window.soundEngine.init();
            window.soundEngine.resume();
            if (window.soundEngine.isMuted !== this.soundMuted) {
                window.soundEngine.toggleMute();
            }
            if (!this.difficultyChosen) {
                this.refreshDifficultySettings();
                this.dom.difficultyModal.classList.remove('hidden');
                this.dom.difficultyChoices[0].focus();
            } else {
                this.startFromMenu();
            }
        });

        this.dom.controlsOpenBtn.addEventListener('click', () => this.openSettings());
        this.dom.arcadeOpenBtn.addEventListener('click', () => this.openArcadeModal());
        this.dom.arcadeCloseBtn.addEventListener('click', () => this.dom.arcadeModal.classList.add('hidden'));
        this.dom.arcadeModeList.addEventListener('click', (event) => {
            const button = event.target.closest('[data-arcade-mode]');
            if (button && !button.disabled) this.startArcadeMode(button.dataset.arcadeMode);
        });
        this.dom.languageEnBtn.addEventListener('click', () => this.setLanguage('en'));
        this.dom.languageRuBtn.addEventListener('click', () => this.setLanguage('ru'));
        this.dom.difficultySelect.addEventListener('change', (event) => {
            this.setDifficulty(event.currentTarget.value);
        });
        this.dom.difficultyChoices.forEach((button) => {
            button.addEventListener('click', () => {
                this.chooseInitialDifficulty(button.dataset.difficultyOption);
            });
        });
        this.dom.exitGameBtn.addEventListener('click', () => this.exitGame());
        this.dom.pauseContinueBtn.addEventListener('click', () => this.resumeGame());
        this.dom.pauseSettingsBtn.addEventListener('click', () => this.openSettings());
        this.dom.pauseSurrenderBtn.addEventListener('click', () => this.surrenderGame());

        this.dom.tutorialOpenBtn.addEventListener('click', () => this.openTutorial());
        this.dom.tutorialCloseBtn.addEventListener('click', () => this.closeTutorial());
        this.dom.tutorialResetBtn.addEventListener('click', () => this.resetTutorial());
        this.dom.tutorialPrevBtn.addEventListener('click', () => this.changeTutorialStep(-1));
        this.dom.tutorialNextBtn.addEventListener('click', () => this.changeTutorialStep(1));

        this.dom.tutorialCanvas.addEventListener('mousemove', (e) => {
            const rect = this.dom.tutorialCanvas.getBoundingClientRect();
            if (this.tutorial) {
                this.tutorial.mouseX = (e.clientX - rect.left) * (this.dom.tutorialCanvas.width / rect.width);
                this.tutorial.mouseY = (e.clientY - rect.top) * (this.dom.tutorialCanvas.height / rect.height);
            }
        });

        this.dom.controlsCloseBtn.addEventListener('click', () => this.closeSettings());

        this.dom.controlsModal.querySelectorAll('.key-binding').forEach((button) => {
            button.addEventListener('click', () => this.beginBindingCapture(button));
        });

        this.dom.wallContrastBtns.forEach((button) => {
            button.addEventListener('click', () => {
                this.highContrastWalls = !this.highContrastWalls;
                this.dom.wallContrastBtns.forEach((toggle) => {
                    toggle.setAttribute('aria-pressed', String(this.highContrastWalls));
                    toggle.textContent = this.t(`КОНТРАСТНЫЕ СТЕНЫ: ${this.highContrastWalls ? 'ВКЛ' : 'ВЫКЛ'}`);
                });
                this.saveGameData();
            });
        });

        this.dom.levelBtn.addEventListener('click', () => {
            this.startGame(this.currentLevel + 1);
        });

        this.dom.restartBtn.addEventListener('click', () => {
            if (this.arcadeMode) {
                this.startArcadeMode(this.arcadeMode);
            } else if (this.difficulty === 'easy') {
                this.startGame(this.progress.checkpointLevel, true);
            } else if (this.currentLevel === 6) {
                this.startGame(6, true);
            } else {
                this.startGame(1);
            }
        });

        this.dom.gameoverHomeBtn.addEventListener('click', () => {
            window.soundEngine.setChaseIntensity(0);
            this.state = 'START';
            this.arcadeMode = null;
            this.dom.gameoverModal.classList.add('hidden');
            this.dom.controlsModal.classList.add('hidden');
            this.dom.startModal.classList.remove('hidden');
            this.refreshDifficultySettings();
            this.refreshStartButton();
            this.dom.startBtn.focus();
        });

        this.dom.victoryRestartBtn.addEventListener('click', () => {
            if (this.arcadeMode) {
                this.returnToArcadeMenu();
            } else {
                this.arcadeMode = null;
                this.startGame(1);
            }
        });

        this.dom.optionalLevelBtn.addEventListener('click', () => {
            this.startGame(6);
        });

        this.dom.cutsceneSkipBtn.addEventListener('click', () => {
            this.finishEndingCutscene();
        });

        this.dom.soundBtn.addEventListener('click', () => {
            this.toggleSound();
        });
    }

    toggleSound() {
        window.soundEngine.init();
        window.soundEngine.resume();
        const muted = window.soundEngine.toggleMute();
        this.soundMuted = muted;
        this.refreshSoundButton();
        this.saveGameData();
    }

    resize() {
        const cssWidth = window.innerWidth;
        const cssHeight = window.innerHeight;
        const hardwareThreads = navigator.hardwareConcurrency || 4;
        const isLowPowerDevice = hardwareThreads <= 4 ||
            (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (isLowPowerDevice) {
            this.lowPowerMode = true;
            this.targetFps = 30;
            this.renderScale = Math.min(0.65, 960 / cssWidth, 540 / cssHeight);
        } else {
            this.lowPowerMode = cssWidth * cssHeight > 2073600;
            this.targetFps = this.lowPowerMode ? 45 : 60;
            this.renderScale = this.lowPowerMode ? 0.8 : 1;
        }
        this.renderScale = Math.max(0.55, Math.min(1, this.renderScale));
        this.frameBudgetMs = 1000 / this.targetFps;

        this.canvas.width = Math.max(320, Math.round(cssWidth * this.renderScale));
        this.canvas.height = Math.max(240, Math.round(cssHeight * this.renderScale));
        this.lightCanvas.width = this.canvas.width;
        this.lightCanvas.height = this.canvas.height;
        if (this.wrapper) this.wrapper.classList.toggle('low-performance', this.lowPowerMode);
    }

    setWarning(text, duration = 2200) {
        if (!this.dom.warningBanner) return;
        this.dom.warningBanner.textContent = this.t(text);
        this.dom.warningBanner.style.opacity = '1';
        clearTimeout(this.warningTimeout);
        this.warningTimeout = setTimeout(() => {
            if (this.dom.warningBanner) this.dom.warningBanner.style.opacity = '0';
        }, duration);
    }

    activateFarthestTrap() {
        const availableTraps = this.maze.traps.filter(trap =>
            trap.armed && trap.owner === 'player'
        );
        if (availableTraps.length === 0) {
            this.setWarning("НЕТ ГОТОВОЙ ЛОВУШКИ, КОТОРАЯ ЕЩЁ ПРИНАДЛЕЖИТ ТЕБЕ.", 2200);
            return;
        }

        const trap = availableTraps.reduce((farthest, candidate) => {
            const candidateDistance = Math.hypot(
                this.player.x - candidate.worldX,
                this.player.y - candidate.worldY
            );
            const farthestDistance = Math.hypot(
                this.player.x - farthest.worldX,
                this.player.y - farthest.worldY
            );
            return candidateDistance > farthestDistance ? candidate : farthest;
        });

        this.triggerTrap(trap);
    }

    triggerTrap(trap) {
        trap.armed = false;
        trap.claimProgress = 0;
        trap.capturedByPlayer = false;
        window.soundEngine.playTrapTrigger();

        if (this.currentLevel === 1) {
            this.setWarning("ЛОВУШКА ЩЁЛКНУЛА.", 2600);
        } else {
            this.monster.investigateTrap(trap);
            this.setWarning(
                trap.owner === 'monster'
                    ? "ТЫ ПОПАЛ В ЛОВУШКУ МОНСТРА! ОН БЕЖИТ ПРОВЕРИТЬ ЗВУК!"
                    : "ЛОВУШКА ЩЁЛКНУЛА! МОНСТР БЕЖИТ ПРОВЕРИТЬ ЗВУК!",
                2600
            );
        }
    }

    startGame(level, resumeCheckpoint = false) {
        clearTimeout(this.cutsceneTimeout);
        this.cutsceneTimeout = null;
        this.dom.endingCutscene.classList.add('hidden');
        this.dom.pauseModal.classList.add('hidden');
        this.dom.controlsModal.classList.add('hidden');
        this.dom.difficultyModal.classList.add('hidden');
        this.currentLevel = level;
        this.trapActivationRequested = false;
        this.leverActivationRequested = false;
        this.throwRequested = false;
        this.throwAimActive = false;
        this.throwAimMode = null;
        this.projectiles = [];
        this.droppedItems = [];
        this.arcadeMouseDown = false;
        this.arcadeShotCooldown = 0;
        this.arcadePortalNoActionCount = 0;
        this.arcadeMeteor = null;
        this.arcadeMeteorCooldown = 1.5;
        this.arcadeLaser = null;
        this.arcadeLaserCooldown = 4;
        this.arcadeTracers = [];
        this.arcadePortalsPlaced = 0;
        const config = this.levelData[this.currentLevel];

        const shouldResume = !this.arcadeMode && level !== 6 &&
            resumeCheckpoint && this.progress.checkpointLevel === level;
        this.coalInFurnace = shouldResume ? this.progress.checkpointCoal : 0;
        if (!this.arcadeMode) {
            this.progress.checkpointLevel = level;
            this.progress.checkpointCoal = this.currentLevel === 6 ? 0 : this.coalInFurnace;
            this.progress.finished = false;
            this.saveGameData();
            this.refreshStartButton();
        }
        this.coalNeeded = config.coal;

        // Maze
        this.maze = new Maze(config.cols, config.rows, 48);
        this.maze.generate(
            this.coalNeeded,
            config.upgrades,
            this.arcadeMode === 'portals' ? 0 : config.portals,
            this.currentLevel >= 4 ? 'compass' : 'map'
        );
        if (ARCADE_LEFT_CLICK_MODES.has(this.arcadeMode)) {
            this.maze.stoneNodes = [];
            this.maze.bombNodes = [];
        }

        // Player
        const pStartX = (this.maze.furnacePos.x + 1) * this.maze.tileSize;
        const pStartY = (this.maze.furnacePos.y + 3) * this.maze.tileSize;
        this.player = new Player(pStartX, pStartY);
        this.player.staminaDrainMultiplier = this.difficulty === 'hard' ? 2 : 1;

        // Monster
        const monsterSpawn = this.maze.getMonsterSpawn();
        this.monster = new Monster(monsterSpawn.x, monsterSpawn.y);
        this.monster.speedMultiplier = this.difficulty === 'hard' ? 2 : 1;
        this.monster.setLevel(this.currentLevel, monsterSpawn.x, monsterSpawn.y);
        const openingCenter = {
            x: (this.maze.furnacePos.x + 2.5) * this.maze.tileSize,
            y: (this.maze.furnacePos.y + 0.5) * this.maze.tileSize
        };
        const mapNode = this.maze.mapNodes[0];
        const openingRoute = [openingCenter];
        if (mapNode && this.currentLevel >= 2) {
            openingRoute.push({
                x: (mapNode.x + 0.5) * this.maze.tileSize,
                y: (mapNode.y + 0.5) * this.maze.tileSize
            });
        }
        if (this.currentLevel >= 2) {
            this.monster.startOpeningRoute(openingRoute, this.maze);
        }

        this.particleSystem = new ParticleSystem();
        this.particleSystem.lowPerformance = this.lowPowerMode;
        this.particleSystem.maxParticles = this.lowPowerMode ? 140 : 220;

        // Update HUD
        this.updateHUD();

        // Hide modals & jumpscare
        this.dom.startModal.classList.add('hidden');
        this.dom.controlsModal.classList.add('hidden');
        this.dom.pauseModal.classList.add('hidden');
        this.dom.levelModal.classList.add('hidden');
        this.dom.gameoverModal.classList.add('hidden');
        this.dom.victoryModal.classList.add('hidden');
        this.dom.arcadeModal.classList.add('hidden');
        const h2 = this.dom.gameoverModal.querySelector('h2');
        const p = this.dom.gameoverModal.querySelector('p');
        if (h2) h2.textContent = this.t('МОНСТР ПОЙМАЛ ВАС');
        if (p) p.textContent = this.t('Огонь в печи угас, и тень поглотила вашу душу...');
        if (this.dom.jumpscareOverlay) this.dom.jumpscareOverlay.classList.remove('active');
        if (this.wrapper) this.wrapper.classList.remove('screen-glitch');

        this.state = 'PLAYING';
        this.refreshDifficultySettings();
        this.lastTime = performance.now();

        this.setWarning(this.t(`УРОВЕНЬ ${this.currentLevel}: СОБЕРИТЕ УГОЛЬ ДЛЯ ПЕЧИ!`), 3000);
    }

    updateHUD() {
        const config = this.levelData[this.currentLevel];
        const arcadeMode = ARCADE_MODES.find(mode => mode.id === this.arcadeMode);
        this.dom.levelTitle.textContent = arcadeMode
            ? `${this.t('АРКАДА')}: ${this.t(arcadeMode.name)}`
            : this.t(config.title);
        this.dom.monsterAbility.textContent = arcadeMode
            ? this.t('АРКАДНЫЙ РЕЖИМ')
            : this.t(config.abilityName);

        this.dom.coalSlots.innerHTML = '';
        for (let i = 0; i < this.coalNeeded; i++) {
            const pip = document.createElement('div');
            pip.className = 'coal-pip' + (i < this.coalInFurnace ? ' filled' : '');
            this.dom.coalSlots.appendChild(pip);
        }

        if (this.player && (this.player.coalCount > 0 || this.player.stoneCount > 0 || this.player.bombCount > 0)) {
            const availableItems = this.getAvailableThrowableItems(this.player);
            if (!availableItems.includes(this.player.selectedItem)) {
                this.player.selectedItem = availableItems[0] || null;
            }
            const capacity = 1 + this.player.pocketUpgradeCount;
            const carried = this.player.coalCount + this.player.stoneCount + this.player.bombCount;
            const items = [];
            if (this.player.stoneCount > 0) {
                items.push(`${this.player.selectedItem === 'stone' ? '▶ ' : ''}${this.t('КАМЕНЬ')} ×${this.player.stoneCount}`);
            }
            if (this.player.coalCount > 0) {
                items.push(`${this.player.selectedItem === 'coal' ? '▶ ' : ''}${this.t('УГОЛЬ')} ×${this.player.coalCount}`);
            }
            if (this.player.bombCount > 0) {
                items.push(`${this.player.selectedItem === 'bomb' ? '▶ ' : ''}${this.t('БОМБА')} ×${this.player.bombCount}`);
            }
            const throwButton = this.t(this.keyName(this.bindings.throwItem[0]));
            this.dom.inventoryText.textContent = `${items.join(' + ')} (${carried}/${capacity}) — ${throwButton}: ${this.t('БРОСИТЬ')} — ${this.t('Колесо мыши: смена предмета')}`;
            this.dom.inventoryText.style.color = '#ff9900';
        } else if (this.player && this.player.pocketUpgradeCount > 0) {
            const capacity = 1 + this.player.pocketUpgradeCount;
            this.dom.inventoryText.textContent = this.t(`РЮКЗАК ПУСТ: 0/${capacity} (УЛУЧШЕНИЙ: ${this.player.pocketUpgradeCount})`);
            this.dom.inventoryText.style.color = '#9dff8a';
        } else {
            this.dom.inventoryText.textContent = this.t("КАРМАНЫ ПУСТЫ (ИЩИТЕ УГОЛЬ ИЛИ КАМНИ)");
            this.dom.inventoryText.style.color = '#aaaaaa';
        }
        if (arcadeMode) {
            this.dom.inventoryText.textContent = this.t(arcadeMode.controls);
            this.dom.inventoryText.style.color = '#ffc274';
        }

        if (this.dom.stealthBadge && this.dom.stealthText && this.player) {
            if (this.player.isHiding) {
                this.dom.stealthBadge.classList.add('active');
                this.dom.stealthText.textContent = this.t(`ТЕНЬ [${this.keyName(this.bindings.hide[0])}]: В ТЕНЯХ (−33%/С)`);
            } else {
                this.dom.stealthBadge.classList.remove('active');
                this.dom.stealthText.textContent = this.t(`ТЕНЬ [${this.keyName(this.bindings.hide[0])}]: НЕАКТИВНО`);
            }
        }
    }

    getAvailableThrowableItems(player) {
        if (!player) return [];
        return ['stone', 'coal', 'bomb'].filter(type => player[`${type}Count`] > 0);
    }

    cycleHeldItem(direction, player = this.player) {
        if (!player) return;
        const availableItems = this.getAvailableThrowableItems(player);
        if (availableItems.length < 2) return false;

        const currentIndex = availableItems.indexOf(player.selectedItem);
        const startIndex = currentIndex < 0
            ? (direction > 0 ? -1 : 0)
            : currentIndex;
        const nextIndex = (startIndex + direction + availableItems.length) % availableItems.length;
        player.selectedItem = availableItems[nextIndex];
        if (player === this.player) this.updateHUD();
        return true;
    }

    openTutorial() {
        window.soundEngine.init();
        window.soundEngine.resume();
        this.dom.startModal.classList.add('hidden');
        this.dom.tutorialModal.classList.remove('hidden');
        this.state = 'TUTORIAL';
        this.resetTutorial();
    }

    closeTutorial() {
        this.dom.tutorialModal.classList.add('hidden');
        this.dom.startModal.classList.remove('hidden');
        this.state = 'START';
        this.tutorial = null;
    }

    resetTutorial() {
        const grid = [
            '1111111111111',
            '1000001000001',
            '1011101011101',
            '1000101000101',
            '1110101010101',
            '1000100000101',
            '1010111110101',
            '1010000010101',
            '1011111010101',
            '1000000010001',
            '1011101111101',
            '1000000000001',
            '1111111111111'
        ].map(row => row.split('').map(cell => Number(cell)));

        grid[11][11] = 0;
        grid[11][12] = 0;
        grid[10][11] = 0;
        grid[10][12] = 0;
        grid[9][7] = 0;

        this.tutorial = {
            step: 0,
            grid,
            baseGrid: grid.map(row => row.slice()),
            tileSize: 48,
            player: new Player(72, 72),
            monster: new Monster(528, 72),
            particles: new ParticleSystem(),
            mouseX: 72,
            mouseY: 72,
            inventory: { stone: 0, coal: 0, bomb: 0 },
            coalInFurnace: 0,
            coalNodes: [{ x: 3, y: 1, active: true }, { x: 5, y: 9, active: true }],
            stoneNodes: [{ x: 1, y: 7, active: true }],
            bombNodes: [{ x: 9, y: 9, active: true }],
            mapNode: { x: 10, y: 9, active: false, kind: 'compass' },
            dropped: [],
            projectiles: [],
            fragile: [{ x: 6, y: 6 }, { x: 6, y: 7 }],
            lever: { x: 7, y: 5, trapId: false },
            leverLatched: false,
            trap: { x: 5, y: 5, raised: false },
            portals: [
                { x: 1, y: 11, target: { x: 11, y: 1 }, color: '#b545ff' },
                { x: 11, y: 1, target: { x: 1, y: 11 }, color: '#00e5ff' }
            ],
            upgrade: { x: 7, y: 9, active: true },
            upgradeCount: 0,
            failureMessage: null,
            visible: {
                coal: false,
                stone: false,
                bomb: false,
                furnace: false,
                monster: false,
                trap: false,
                portal: false,
                upgrade: false,
                fragile: false,
                map: false
            },
            completed: new Set()
        };
        this.tutorial.coalNodes.forEach(item => item.active = false);
        this.tutorial.stoneNodes.forEach(item => item.active = false);
        this.tutorial.bombNodes.forEach(item => item.active = false);
        this.tutorial.upgrade.active = false;
        this.tutorial.maze = new Maze(13, 13, this.tutorial.tileSize);
        this.tutorial.maze.grid = this.tutorial.grid;
        this.tutorial.maze.furnacePos = { x: 11, y: 11, w: 2, h: 2 };
        const tutorialTunnelCells = [
            { x: 6, y: 11 },
            { x: 7, y: 11 },
            { x: 8, y: 11 }
        ];
        this.tutorial.maze.monsterTunnels = [{
            orientation: 'horizontal',
            cells: tutorialTunnelCells,
            entrances: [{ x: 5, y: 11 }, { x: 9, y: 11 }]
        }];
        this.tutorial.maze.monsterTunnelCells = new Map(
            tutorialTunnelCells.map(cell => [`${cell.x},${cell.y}`, 'horizontal'])
        );
        this.tutorial.maze.monsterTunnelWalls = new Set(
            tutorialTunnelCells.flatMap(cell => [
                `${cell.x},${cell.y - 1}`,
                `${cell.x},${cell.y + 1}`
            ])
        );
        tutorialTunnelCells.forEach(cell => {
            this.tutorial.grid[cell.y][cell.x] = 1;
        });
        this.tutorial.maze.spikeTraps = [{
            x: this.tutorial.trap.x,
            y: this.tutorial.trap.y,
            worldX: (this.tutorial.trap.x + 0.5) * this.tutorial.tileSize,
            worldY: (this.tutorial.trap.y + 0.5) * this.tutorial.tileSize,
            kind: 'lever',
            phase: 'hidden',
            raised: false
        }];
        this.tutorial.maze.levers = [{
            x: this.tutorial.lever.x,
            y: this.tutorial.lever.y,
            worldX: (this.tutorial.lever.x + 0.5) * this.tutorial.tileSize,
            worldY: (this.tutorial.lever.y + 0.5) * this.tutorial.tileSize,
            trapId: 0
        }];
        this.tutorial.maze.teleports = this.tutorial.portals.map((portal, id) => ({
            id,
            x: portal.x,
            y: portal.y,
            worldX: (portal.x + 0.5) * this.tutorial.tileSize,
            worldY: (portal.y + 0.5) * this.tutorial.tileSize,
            targetIndex: this.tutorial.portals.findIndex(target =>
                target.x === portal.target.x && target.y === portal.target.y
            ),
            color: portal.color
        }));
        this.updateTutorialPanel();
    }

    changeTutorialStep(direction) {
        if (!this.tutorial) return;
        this.tutorial.step = Math.max(0, Math.min(this.tutorialSteps().length - 1, this.tutorial.step + direction));
        this.updateTutorialPanel();
    }

    tutorialSteps() {
        return [
            { title: 'Движение и факел', text: 'Пользуйтесь клавишами перемещения. Мышь направляет луч факела и прицел броска.', task: 'Задача: походите по карте и посмотрите на предметы вокруг.' },
            { title: 'Спринт и тени', text: 'Shift ускоряет движение, но монстр слышит бег начиная с 4 уровня. Ctrl, C или назначенная клавиша прячут вас в тенях.', task: 'Задача: попробуйте спрятаться в тени и восстановить выносливость.' },
            { title: 'Уголь и печь', text: 'Подойдите к оранжевому углю. Подойдите к печи в правом нижнем углу, чтобы положить уголь внутрь.', task: 'Задача: подберите уголь и принесите его к печи.' },
            { title: 'Камень и рюкзак', text: 'Камень подбирается в слоте рюкзака. Зажмите левую кнопку мыши, чтобы прицелиться, затем отпустите её для броска. На земле камень можно поднять обратно.', task: 'Задача: подберите серый камень и бросьте его в стену.' },
            { title: 'Точность броска', text: 'Столкновение камня или угля со стеной оставляет предмет на земле. Начиная с 4 уровня монстр бежит проверить место приземления.', task: 'Задача: бросьте предмет и посмотрите, куда идёт монстр.' },
            { title: 'Оглушение монстра', text: 'Попадание камнем или углём оглушает монстра на 2 секунды. Бомба оглушает монстра на 7,5 секунды, только если он находится в зоне взрыва 3×3 клетки.', task: 'Задача: попадите в монстра камнем, затем проверьте действие бомбы.' },
            { title: 'Бомба и печь', text: 'Бомба взрывается о стену или по истечении полёта. Взрыв разрушает стены и может убить игрока в квадрате 3×3 клетки.', task: 'Задача: запомните опасную область и не бросайте бомбу в печь.' },
            { title: 'Ловушки и рычаги', text: 'Шипы могут быть автоматическими или связанными с рычагом. Рычаг переключает шипы. На 4 уровне монстр слышит рычаги и подъём шипов.', task: `Задача: подойдите к рычагу и нажмите назначенную клавишу ${this.keyName(this.bindings.activateLever[0])}.` },
            { title: 'Порталы и улучшения', text: 'Пара порталов перемещает игрока в связанную точку. Улучшения рюкзака увеличивают число общих слотов предметов до конца уровня.', task: 'Задача: подойдите к зелёному улучшению и к фиолетовому порталу.' },
            { title: 'Хрупкие стены и победа', text: 'Обычные на вид стены с чёрными трещинами хрупкие. Любой брошенный предмет разрушает их. Соберите уголь и заполните печь, чтобы завершить уровень.', task: 'Задача: используйте предмет против треснувшей стены у центра карты.' },
            { title: 'Карта и компас', text: 'Карта показывает лабиринт, цвета комнат, ваше положение, порталы, шипы и рычаги, но не предметы. Компас с четвёртого уровня дополнительно показывает монстра красной точкой.', task: 'Задача: найдите и подберите карту с компасом, затем найдите на ней цветные комнаты, порталы, шипы и рычаг.' }
        ];
    }

    updateTutorialPanel() {
        if (!this.tutorial) return;
        const steps = this.tutorialSteps();
        const step = steps[this.tutorial.step];
        const s = this.tutorial.step;
        const v = this.tutorial.visible;
        v.coal = s === 2 || s === 4 || s === 9;
        v.stone = s === 3 || s === 4 || s === 5;
        v.bomb = s === 5 || s === 6;
        v.furnace = s === 2 || s === 6 || s === 9;
        v.monster = s === 4 || s === 5 || s === 6 || s === 7;
        v.trap = s === 7;
        v.portal = s === 8;
        v.upgrade = s === 8;
        v.fragile = s === 9;
        v.map = s === 10;
        v.monster = v.monster || v.map;

        this.tutorial.coalNodes.forEach(item => item.active = v.coal);
        this.tutorial.stoneNodes.forEach(item => item.active = v.stone);
        this.tutorial.bombNodes.forEach(item => item.active = v.bomb);
        this.tutorial.upgrade.active = v.upgrade;
        this.tutorial.mapNode.active = v.map;
        this.tutorial.failureMessage = null;
        this.throwRequested = false;
        this.throwAimActive = false;
        this.throwAimMode = null;
        this.tutorial.dropped = [];
        this.tutorial.projectiles = [];
        this.tutorial.inventory = { stone: 0, coal: 0, bomb: 0 };
        this.tutorial.coalInFurnace = 0;
        this.tutorial.upgradeCount = 0;
        this.tutorial.trap.raised = false;
        this.tutorial.leverLatched = false;
        this.tutorial.particles.particles = [];
        this.tutorial.grid = this.tutorial.baseGrid.map(row => row.slice());
        this.tutorial.maze.grid = this.tutorial.grid;
        this.tutorial.maze.monsterTunnels[0].cells.forEach(cell => {
            this.tutorial.grid[cell.y][cell.x] = 1;
        });
        this.tutorial.maze.spikeTraps[0].raised = false;
        this.tutorial.player.reset(72, 72);
        this.tutorial.monster.setLevel(v.monster ? 4 : 1, 528, 72);
        if (v.fragile) {
            this.tutorial.fragile.forEach(pos => {
                this.tutorial.grid[pos.y][pos.x] = 2;
            });
        }
        this.dom.tutorialProgress.textContent = this.t(`ШАГ ${this.tutorial.step + 1} ИЗ ${steps.length}`);
        this.dom.tutorialStepTitle.textContent = this.t(step.title);
        this.dom.tutorialStepText.textContent = this.t(step.text);
        this.dom.tutorialTask.textContent = this.t(step.task);
        this.dom.tutorialPrevBtn.disabled = this.tutorial.step === 0;
        this.dom.tutorialNextBtn.disabled = this.tutorial.step === steps.length - 1;
    }

    tutorialFurnaceHit(x, y, margin = 32) {
        const { furnacePos, tileSize } = this.tutorial.maze;
        const left = furnacePos.x * tileSize - margin;
        const top = furnacePos.y * tileSize - margin;
        const right = (furnacePos.x + furnacePos.w) * tileSize + margin;
        const bottom = (furnacePos.y + furnacePos.h) * tileSize + margin;
        return x >= left && x <= right && y >= top && y <= bottom;
    }

    updateTutorial(dt) {
        const t = this.tutorial;
        if (!t || t.failureMessage) return;
        t.player.coalCount = t.inventory.coal;
        t.player.stoneCount = t.inventory.stone;
        t.player.bombCount = t.inventory.bomb;
        const input = this.getPlayerInput(t.player, 'tutorial');
        t.player.update(
            dt,
            input,
            { x: t.mouseX, y: t.mouseY },
            t.maze,
            t.particles
        );
        if (t.visible.monster) {
            t.monster.update(
                dt,
                t.player,
                t.maze,
                t.particles,
                (text, duration) => this.setWarning(text, duration)
            );
        }
        t.particles.update(dt);

        this.updateThrownItems(dt, {
            player: t.player,
            mouseWorldPos: { x: t.mouseX, y: t.mouseY },
            maze: t.maze,
            monster: t.visible.monster ? t.monster : null,
            projectiles: t.projectiles,
            particles: t.particles,
            setWarning: (text, duration) => this.setWarning(text, duration),
            landItem: projectile => {
                t.dropped.push({ type: projectile.type, x: projectile.x, y: projectile.y });
                this.investigateTutorialLanding(projectile);
            },
            explodeBomb: projectile => this.explodeTutorialBomb(projectile),
            hitFurnace: () => {
                t.failureMessage = 'печь разрушелась вместе с вашими надеждами на победу над монстром';
            },
            depositCoal: projectile => {
                if (!this.tutorialFurnaceHit(projectile.x, projectile.y)) return false;
                t.coalInFurnace++;
                window.soundEngine.playFurnaceStoke();
                t.particles.emitLevelExplosion(
                    (t.maze.furnacePos.x + t.maze.furnacePos.w / 2) * t.tileSize,
                    (t.maze.furnacePos.y + t.maze.furnacePos.h / 2) * t.tileSize
                );
                this.setWarning('УГОЛЬ В ПЕЧИ ТУТОРИАЛА', 1400);
                return true;
            }
        });
        t.inventory.coal = t.player.coalCount;
        t.inventory.stone = t.player.stoneCount;
        t.inventory.bomb = t.player.bombCount;

        for (const listName of ['coalNodes', 'stoneNodes', 'bombNodes']) {
            for (const item of t[listName]) {
                if (!item.active) continue;
                const carried = t.inventory.coal + t.inventory.stone + t.inventory.bomb;
                const capacity = 1 + t.upgradeCount;
                if (carried >= capacity) break;
                const wx = (item.x + 0.5) * t.tileSize;
                const wy = (item.y + 0.5) * t.tileSize;
                if (Math.hypot(t.player.x - wx, t.player.y - wy) < 32) {
                    if (t.player.isHiding) {
                        this.setWarning('НЕЛЬЗЯ ПОДОБРАТЬ ПРЕДМЕТ В ТЕНИ', 1200);
                        break;
                    }
                    item.active = false;
                    if (listName === 'coalNodes') t.inventory.coal++;
                    if (listName === 'stoneNodes') t.inventory.stone++;
                    if (listName === 'bombNodes') t.inventory.bomb++;
                    window.soundEngine.playCoalPickup();
                }
            }
        }

        if (t.visible.map && t.mapNode.active &&
            Math.hypot(
                t.player.x - (t.mapNode.x + 0.5) * t.tileSize,
                t.player.y - (t.mapNode.y + 0.5) * t.tileSize
            ) < 32) {
            if (!t.player.isHiding) {
                t.mapNode.active = false;
                t.player.hasMap = true;
                t.player.hasCompass = true;
                window.soundEngine.playCoalPickup();
                this.setWarning('КАРТА И КОМПАС: МОНСТР ПОКАЗАН КРАСНОЙ ТОЧКОЙ.', 2000);
            }
        }

        for (let i = t.dropped.length - 1; i >= 0; i--) {
            const item = t.dropped[i];
            const carried = t.inventory.coal + t.inventory.stone + t.inventory.bomb;
            if (carried >= 1 + t.upgradeCount) break;
            if (Math.hypot(t.player.x - item.x, t.player.y - item.y) < 32 &&
                !t.player.isHiding) {
                t.inventory[item.type]++;
                t.dropped.splice(i, 1);
                window.soundEngine.playCoalPickup();
            }
        }

        if (t.visible.upgrade && t.upgrade.active) {
            const wx = (t.upgrade.x + 0.5) * t.tileSize;
            const wy = (t.upgrade.y + 0.5) * t.tileSize;
            if (Math.hypot(t.player.x - wx, t.player.y - wy) < 32) {
                t.upgrade.active = false;
                t.upgradeCount++;
                this.setWarning('РЮКЗАК УЛУЧШЕН!', 1400);
            }
        }

        if (t.player.teleportCooldown <= 0 && t.visible.portal) for (const portal of t.portals) {
            const px = (portal.x + 0.5) * t.tileSize;
            const py = (portal.y + 0.5) * t.tileSize;
            if (Math.hypot(t.player.x - px, t.player.y - py) < 24) {
                t.player.x = (portal.target.x + 0.5) * t.tileSize;
                t.player.y = (portal.target.y + 0.5) * t.tileSize;
                t.player.teleportCooldown = 2.0;
                t.player.scentTrail = [];
                window.soundEngine.playTeleport();
                t.particles.emitPortalWarp(t.player.x, t.player.y, '#c46bff');
                break;
            }
        }

        const lx = (t.lever.x + 0.5) * t.tileSize;
        const ly = (t.lever.y + 0.5) * t.tileSize;
        if (t.visible.trap && this.isActionDown('activateLever') &&
            Math.hypot(t.player.x - lx, t.player.y - ly) < 36) {
            if (!t.leverLatched) {
                t.trap.raised = !t.trap.raised;
                t.maze.spikeTraps[0].raised = t.trap.raised;
                t.lever.trapId = t.trap.raised;
                t.leverLatched = true;
                window.soundEngine.playTrapTrigger();
                t.monster.reportNoise(t.player.x, t.player.y, 'рычаг');
                this.setWarning(t.trap.raised ? 'ШИПЫ ПОДНЯТЫ' : 'ШИПЫ ОПУЩЕНЫ', 1400);
            }
        } else {
            t.leverLatched = false;
        }

        const furnace = t.maze.furnacePos;
        const furnaceLeft = furnace.x * t.tileSize;
        const furnaceTop = furnace.y * t.tileSize;
        const nearestX = Math.max(furnaceLeft, Math.min(
            t.player.x,
            (furnace.x + furnace.w) * t.tileSize
        ));
        const nearestY = Math.max(furnaceTop, Math.min(
            t.player.y,
            (furnace.y + furnace.h) * t.tileSize
        ));
        if (t.inventory.coal > 0 &&
            Math.hypot(t.player.x - nearestX, t.player.y - nearestY) <= t.player.radius + 22) {
            t.inventory.coal--;
            t.coalInFurnace++;
            window.soundEngine.playFurnaceStoke();
            t.particles.emitLevelExplosion(576, 576);
            this.setWarning('УГОЛЬ ПОМЕЩЁН В ПЕЧЬ ТУТОРИАЛА', 1400);
        }

        t.player.coalCount = t.inventory.coal;
        t.player.stoneCount = t.inventory.stone;
        t.player.bombCount = t.inventory.bomb;
        t.player.pocketUpgradeCount = t.upgradeCount;
        t.inventory.coal = t.player.coalCount;
        t.inventory.stone = t.player.stoneCount;
        t.inventory.bomb = t.player.bombCount;
        if (t.visible.monster && t.monster.stunTimer <= 0 &&
            Math.hypot(t.player.x - t.monster.x, t.player.y - t.monster.y) <
                t.player.radius + t.monster.radius) {
            t.failureMessage = 'МОНСТР ПОЙМАЛ ВАС';
        }
    }

    investigateTutorialLanding(projectile) {
        const t = this.tutorial;
        if (!t || t.step < 4) return;
        t.monster.investigateLanding(
            projectile.x,
            projectile.y,
            projectile.type,
            t.maze,
            (text, duration) => this.setWarning(text, duration)
        );
    }

    explodeTutorialBomb(p) {
        const t = this.tutorial;
        if (!t) return;
        t.maze.destroyWallsInRadius(p.x, p.y);
        t.particles.emitLevelExplosion(p.x, p.y);
        const monsterInBlastArea = t.maze.isWithinBlastArea(t.monster.x, t.monster.y, p.x, p.y);
        if (monsterInBlastArea) {
            t.monster.stun(
                (text, duration) => this.setWarning(text, duration),
                7.5,
                { x: p.x, y: p.y },
                t.maze
            );
        }
        if (t.maze.isWithinBlastArea(t.player.x, t.player.y, p.x, p.y)) {
            t.failureMessage = 'вы развеелись в пепел';
        }
        this.setWarning(monsterInBlastArea
            ? 'БОМБА ВЗОРВАЛАСЬ. МОНСТР ОГЛУШЁН НА 7,5 СЕКУНД.'
            : 'БОМБА ВЗОРВАЛАСЬ. МОНСТР ВНЕ РАДИУСА ПОРАЖЕНИЯ.', 2200);
    }

    // --- MAIN UPDATE LOOP ---
    explodeBomb(projectile) {
        const destroyed = this.maze.destroyWallsInRadius(projectile.x, projectile.y);
        this.shakeAmount = 18;
        this.particleSystem.emitLevelExplosion(projectile.x, projectile.y);
        this.setWarning(destroyed > 0
            ? `БОМБА ВЗОРВАЛАСЬ! РАЗРУШЕНО СТЕН: ${destroyed}`
            : "БОМБА ВЗОРВАЛАСЬ!", 2200);

        if (this.monster) {
            const monsterInBlastArea = this.maze.isWithinBlastArea(
                this.monster.x,
                this.monster.y,
                projectile.x,
                projectile.y
            );
            if (monsterInBlastArea) {
                if (this.currentLevel >= 2) this.unlockArcadeMode('meteor');
                this.monster.stun(
                    (text, duration) => this.setWarning(text, duration),
                    7.5,
                    this.monster.level >= 2 ? { x: projectile.x, y: projectile.y } : null,
                    this.monster.level >= 2 ? this.maze : null
                );
                this.setWarning('БОМБА ВЗОРВАЛАСЬ. МОНСТР ОГЛУШЁН НА 7,5 СЕКУНД.', 2800);
            } else {
                if (this.monster.level >= 4) {
                    this.monster.reportNoise(projectile.x, projectile.y, 'взрыв');
                }
            }
        }

        if (this.maze.isWithinBlastArea(this.player.x, this.player.y, projectile.x, projectile.y)) {
            this.loseFromBombBlast();
        }
    }

    showBombGameOver(title, description) {
        window.soundEngine.setChaseIntensity(0);
        if (this.dom.jumpscareOverlay) this.dom.jumpscareOverlay.classList.remove('active');
        if (this.wrapper) this.wrapper.classList.remove('screen-glitch');
        this.state = 'GAMEOVER';
        const h2 = this.dom.gameoverModal.querySelector('h2');
        const p = this.dom.gameoverModal.querySelector('p');
        if (h2) h2.textContent = title;
        if (p) p.textContent = description;
        this.dom.restartBtn.textContent = this.restartButtonLabel();
        this.dom.gameoverModal.classList.remove('hidden');
    }

    loseFromBombBlast() {
        this.showBombGameOver('вы развеелись в пепел', 'Взрывом бомбы уничтожил вас вместе с окружающей местностью.');
    }

    loseFromDestroyedFurnace() {
        this.showBombGameOver(
            'печь разрушелась вместе с вашими надеждами на победу над монстром',
            'Ваша последняя надежда превратилась в пепел.'
        );
    }

    landThrownItem(projectile) {
        this.droppedItems.push({
            type: projectile.type,
            x: projectile.x,
            y: projectile.y
        });
        if (this.monster) {
            this.monster.investigateLanding(
                projectile.x,
                projectile.y,
                projectile.type,
                this.maze,
                (text, duration) => this.setWarning(text, duration)
            );
        }
    }

    bombHitsFurnace(projectile) {
        const furnaceX = this.maze.furnacePos.x * this.maze.tileSize;
        const furnaceY = this.maze.furnacePos.y * this.maze.tileSize;
        const furnaceRight = furnaceX + this.maze.furnacePos.w * this.maze.tileSize;
        const furnaceBottom = furnaceY + this.maze.furnacePos.h * this.maze.tileSize;
        const margin = 32;
        return projectile.x >= furnaceX - margin &&
            projectile.x <= furnaceRight + margin &&
            projectile.y >= furnaceY - margin &&
            projectile.y <= furnaceBottom + margin;
    }

    saveCoalCheckpoint() {
        if (this.difficulty === 'easy') return;
        this.progress.checkpointLevel = this.currentLevel;
        this.progress.checkpointCoal = this.coalInFurnace;
        this.saveGameData();
        this.refreshStartButton();
    }

    depositThrownCoal(projectile) {
        if (projectile.type !== 'coal') return false;
        const furnaceX = this.maze.furnacePos.x * this.maze.tileSize;
        const furnaceY = this.maze.furnacePos.y * this.maze.tileSize;
        const furnaceRight = furnaceX + this.maze.furnacePos.w * this.maze.tileSize;
        const furnaceBottom = furnaceY + this.maze.furnacePos.h * this.maze.tileSize;
        const hitboxMargin = 32;
        if (projectile.x < furnaceX - hitboxMargin ||
            projectile.x > furnaceRight + hitboxMargin ||
            projectile.y < furnaceY - hitboxMargin ||
            projectile.y > furnaceBottom + hitboxMargin) {
            return false;
        }

        if (this.coalInFurnace >= this.coalNeeded) return true;

        this.coalInFurnace++;
        this.saveCoalCheckpoint();
        window.soundEngine.playFurnaceStoke();
        this.particleSystem.emitLevelExplosion(
            furnaceX + this.maze.furnacePos.w * this.maze.tileSize / 2,
            furnaceY + this.maze.furnacePos.h * this.maze.tileSize / 2
        );
        this.updateHUD();

        if (this.coalInFurnace >= this.coalNeeded) {
            this.onLevelComplete();
        } else {
            this.setWarning(`УГОЛЬ В ПЕЧИ! ОСТАЛОСЬ: ${this.coalNeeded - this.coalInFurnace} ШТ.`, 2000);
        }
        return true;
    }

    throwCarriedItem(context = null) {
        const player = context ? context.player : this.player;
        const projectiles = context ? context.projectiles : this.projectiles;
        const mouseWorldPos = context ? context.mouseWorldPos : this.mouseWorldPos;
        const setWarning = context ? context.setWarning : (text, duration) => this.setWarning(text, duration);
        if (!player) return;

        const availableItems = this.getAvailableThrowableItems(player);
        if (!availableItems.includes(player.selectedItem)) {
            player.selectedItem = availableItems[0] || null;
        }
        const type = player.selectedItem;

        if (!type) {
            setWarning("В КАРМАНАХ НЕТ ПРЕДМЕТОВ!", 900);
            return;
        }

        if (!context && ARCADE_LEFT_CLICK_MODES.has(this.arcadeMode) && type === 'coal') {
            setWarning(this.t('В этом режиме уголь нельзя бросать. Подойдите к печи.'), 1800);
            return;
        }

        player[`${type}Count`]--;
        if (player[`${type}Count`] === 0) {
            player.selectedItem = this.getAvailableThrowableItems(player)[0] || null;
        }

        let dx = mouseWorldPos.x - player.x;
        let dy = mouseWorldPos.y - player.y;
        const length = Math.hypot(dx, dy);
        if (length < 1) {
            dx = Math.cos(player.angle);
            dy = Math.sin(player.angle);
        } else {
            dx /= length;
            dy /= length;
        }

        projectiles.push({
            type,
            x: player.x + dx * 20,
            y: player.y + dy * 20,
            vx: dx * 520,
            vy: dy * 520,
            life: 1.8,
            portalCooldown: 0,
            radius: type === 'stone' ? 7 : type === 'bomb' ? 10 : 8
        });

        window.soundEngine.playCoalPickup();
        setWarning(type === 'stone'
            ? "КАМЕНЬ БРОШЕН!"
            : type === 'bomb'
                ? "БОМБА БРОШЕНА!"
                : "УГОЛЬ БРОШЕН!", 1000);
        if (!context) this.updateHUD();
    }

    updateThrownItems(dt, context = null) {
        const player = context ? context.player : this.player;
        const maze = context ? context.maze : this.maze;
        const monster = context ? context.monster : this.monster;
        const projectiles = context ? context.projectiles : this.projectiles;
        const setWarning = context ? context.setWarning : (text, duration) => this.setWarning(text, duration);
        const landItem = context ? context.landItem : projectile => this.landThrownItem(projectile);
        const explodeBomb = context ? context.explodeBomb : projectile => this.explodeBomb(projectile);
        const bombHitsFurnace = context
            ? projectile => this.tutorialFurnaceHit(projectile.x, projectile.y)
            : projectile => this.bombHitsFurnace(projectile);
        const depositCoal = context
            ? projectile => context.depositCoal(projectile)
            : projectile => this.depositThrownCoal(projectile);
        const particles = context ? context.particles : this.particleSystem;
        if (this.throwRequested) {
            this.throwRequested = false;
            this.throwCarriedItem(context);
        }

        for (let i = projectiles.length - 1; i >= 0; i--) {
            const projectile = projectiles[i];
            projectile.life -= dt;
            projectile.portalCooldown = Math.max(0, (projectile.portalCooldown || 0) - dt);

            let nextX = projectile.x + projectile.vx * dt;
            let nextY = projectile.y + projectile.vy * dt;
            if (projectile.portalCooldown <= 0) {
                const entryTele = maze.teleports.find(tele =>
                    Math.hypot(nextX - tele.worldX, nextY - tele.worldY) <= 26 + projectile.radius
                );
                const exitTele = entryTele && maze.teleports[entryTele.targetIndex];
                if (entryTele && exitTele) {
                    particles.emitPortalWarp(nextX, nextY, entryTele.color);
                    projectile.x = exitTele.worldX;
                    projectile.y = exitTele.worldY;
                    projectile.portalCooldown = 0.2;
                    nextX = projectile.x;
                    nextY = projectile.y;
                    window.soundEngine.playTeleport();
                    particles.emitPortalWarp(nextX, nextY, exitTele.color);
                }
            }
            const fragileDestroyed = maze.destroyFragileWallAt(nextX, nextY, projectile.radius);
            if (fragileDestroyed > 0) {
                if (!context) this.shakeAmount = Math.max(this.shakeAmount, 5);
                projectile.brokeFragileWall = true;
                (context ? context.particles : this.particleSystem).emitLevelExplosion(nextX, nextY);
                setWarning("ХРУПКАЯ СТЕНА РАЗРУШЕНА!", 1400);
            }
            if (projectile.type === 'bomb' && bombHitsFurnace({
                ...projectile,
                x: nextX,
                y: nextY
            })) {
                projectile.x = nextX;
                projectile.y = nextY;
                if (context) context.hitFurnace();
                else this.loseFromDestroyedFurnace();
                projectiles.splice(i, 1);
                continue;
            }
            if (projectile.type === 'bomb') {
                const hitWall = maze.checkCollision(
                    nextX,
                    nextY,
                    projectile.radius,
                    'projectile',
                    projectile.x,
                    projectile.y
                );
                if (projectile.life <= 0 || hitWall) {
                    projectile.x = nextX;
                    projectile.y = nextY;
                    projectile.life = 0;
                    projectile.exploded = true;
                    explodeBomb(projectile);
                } else {
                    projectile.x = nextX;
                    projectile.y = nextY;
                }
                if (projectile.exploded) {
                    projectiles.splice(i, 1);
                    continue;
                }
            }
            if (projectile.type === 'coal') {
                const furnaceHit = depositCoal({
                    ...projectile,
                    x: nextX,
                    y: nextY
                });
                if (furnaceHit) {
                    projectile.life = 0;
                    projectile.depositedInFurnace = true;
                }
            }
            if (projectile.depositedInFurnace) {
                projectiles.splice(i, 1);
                continue;
            }
            if (maze.checkCollision(nextX, nextY, projectile.radius, 'projectile', projectile.x, projectile.y)) {
                landItem(projectile);
                projectile.life = 0;
                projectile.landed = true;
            } else {
                projectile.x = nextX;
                projectile.y = nextY;
            }

            if (monster && Math.hypot(projectile.x - monster.x, projectile.y - monster.y) < monster.radius + projectile.radius) {
                projectile.life = 0;
                projectile.hitMonster = true;
                if (projectile.type === 'bomb') {
                    projectile.exploded = true;
                    explodeBomb(projectile);
                } else {
                    monster.stun(setWarning);
                    if (!context && projectile.brokeFragileWall && this.currentLevel >= 2) {
                        this.unlockArcadeMode('laser');
                    }
                }
            }

            if (projectile.life <= 0 &&
                projectile.landed !== true &&
                projectile.hitMonster !== true &&
                !maze.checkCollision(projectile.x, projectile.y, projectile.radius, 'projectile')) {
                landItem(projectile);
            }
            if (projectile.life <= 0) {
                projectiles.splice(i, 1);
            }
        }
    }

    update(dt) {
        if (this.state === 'TUTORIAL') {
            this.updateTutorial(dt);
            return;
        }
        if (this.state !== 'PLAYING') return;

        // Camera shake decay
        if (this.shakeAmount > 0) {
            this.shakeAmount = Math.max(0, this.shakeAmount - 20 * dt);
        }

        // Mouse coordinates with camera
        this.mouseWorldPos.x = this.mousePos.x + this.camera.x;
        this.mouseWorldPos.y = this.mousePos.y + this.camera.y;

        // Entities update
        this.player.update(
            dt,
            this.getPlayerInput(this.player, 'game'),
            this.mouseWorldPos,
            this.maze,
            this.particleSystem
        );
        this.monster.update(dt, this.player, this.maze, this.particleSystem, (t, d) => this.setWarning(t, d));
        this.particleSystem.update(dt);
        this.updateThrownItems(dt);
        this.updateArcadeMode(dt);
        if (this.state !== 'PLAYING') return;

        this.updateSpikeTraps(dt);
        if (this.leverActivationRequested) {
            this.leverActivationRequested = false;
            this.activateNearbyLever();
        }

        const trapInteractionUnderPlayer = this.maze.traps.some(trap =>
            (trap.owner === 'monster' || !trap.armed) &&
            Math.hypot(this.player.x - trap.worldX, this.player.y - trap.worldY) <= this.player.radius + 8
        );
        if (this.trapActivationRequested) {
            this.trapActivationRequested = false;
            if (!trapInteractionUnderPlayer) this.activateFarthestTrap();
        }

        for (const trap of this.maze.traps) {
            const isPlayerOnTrap = Math.hypot(
                this.player.x - trap.worldX,
                this.player.y - trap.worldY
            ) <= this.player.radius + 8;

            if (trap.armed) {
                trap.claimProgress = 0;
                if (trap.owner === 'monster' && isPlayerOnTrap) this.triggerTrap(trap);
                continue;
            }

            if (!isPlayerOnTrap) {
                trap.claimProgress = 0;
                continue;
            }

            if (this.isActionDown('activateTrap')) {
                trap.claimProgress += dt;
                if (trap.claimProgress >= this.trapClaimDuration) {
                    const isRearming = trap.owner === 'player';
                    trap.owner = 'player';
                    trap.armed = true;
                    trap.capturedByPlayer = true;
                    trap.claimProgress = 0;
                    window.soundEngine.playCoalPickup();
                    this.setWarning(
                        isRearming
                            ? "ТВОЯ ЛОВУШКА ПЕРЕЗАРЯЖЕНА И ГОТОВА К АКТИВАЦИИ."
                            : "СРАБОТАВШАЯ ЛОВУШКА ЗАХВАЧЕНА! ОНА СНОВА ГОТОВА К АКТИВАЦИИ.",
                        2600
                    );
                }
            } else {
                trap.claimProgress = 0;
            }
        }

        // Real-time Stealth HUD update
        if (this.dom.stealthBadge && this.dom.stealthText) {
            if (this.player.isHiding) {
                this.dom.stealthBadge.classList.add('active');
                this.dom.stealthText.textContent = this.t(`ТЕНЬ [${this.keyName(this.bindings.hide[0])}]: В ТЕНЯХ (−33%/С)`);
            } else {
                this.dom.stealthBadge.classList.remove('active');
                this.dom.stealthText.textContent = this.t(`ТЕНЬ [${this.keyName(this.bindings.hide[0])}]: НЕАКТИВНО`);
            }
        }

        // Volumetric creeping fog drifting in corridors
        this.particleSystem.emitFog(this.camera.x, this.camera.y, this.canvas.width, this.canvas.height);

        // Furnace continuous embers & smoke
        const fWidth = this.maze.furnacePos.w * this.maze.tileSize;
        const fHeight = this.maze.furnacePos.h * this.maze.tileSize;
        this.particleSystem.emitFurnace(
            this.maze.furnacePos.x * this.maze.tileSize,
            this.maze.furnacePos.y * this.maze.tileSize,
            fWidth, fHeight
        );

        // --- Interactions ---
        // 1. Pick Coal
        const carriedCoalCount = this.player.coalCount;
        const carriedStoneCount = this.player.stoneCount;
        const carriedBombCount = this.player.bombCount;
        const coalCapacity = 1 + this.player.pocketUpgradeCount;
        if (carriedCoalCount + carriedStoneCount + carriedBombCount < coalCapacity) {
            for (const coal of this.maze.coalNodes) {
                if (coal.active) {
                    const coalWorldX = (coal.x + 0.5) * this.maze.tileSize;
                    const coalWorldY = (coal.y + 0.5) * this.maze.tileSize;
                    const dist = Math.hypot(this.player.x - coalWorldX, this.player.y - coalWorldY);
                    if (dist < 32) {
                        if (this.player.isHiding) {
                            // Player cannot pick up coal while hiding in shadows!
                            this.setWarning(`⚠️ ТЫ В ТЕНЯХ: НЕЛЬЗЯ БРАТЬ УГОЛЬ (ОТПУСТИ ${this.keyName(this.bindings.hide[0])})!`, 1200);
                        } else {
                            coal.active = false;
                            this.player.coalCount++;
                            window.soundEngine.playCoalPickup();
                            this.setWarning(
                                `ВЫ НЕСЁТЕ ${this.player.coalCount} ИЗ ${coalCapacity} КУСКОВ УГЛЯ!`,
                                2000
                            );
                            this.updateHUD();
                            break;
                        }
                    }
                }
            }
        }

        // Pick up throw stones. They use the same backpack slot as coal.
        if (this.player.coalCount + this.player.stoneCount + this.player.bombCount < coalCapacity) {
            for (const stone of this.maze.stoneNodes) {
                if (!stone.active) continue;
                const stoneWorldX = (stone.x + 0.5) * this.maze.tileSize;
                const stoneWorldY = (stone.y + 0.5) * this.maze.tileSize;
                const dist = Math.hypot(this.player.x - stoneWorldX, this.player.y - stoneWorldY);
                if (dist < 32) {
                    if (!this.player.isHiding) {
                        stone.active = false;
                        this.player.stoneCount++;
                        window.soundEngine.playCoalPickup();
                        this.setWarning(
                            `КАМЕНЬ ПОДОБРАН! СЛОТОВ: ${this.player.coalCount + this.player.stoneCount + this.player.bombCount}/${coalCapacity}`,
                            2000
                        );
                        this.updateHUD();
                        break;
                    }
                }
            }

            if (this.player.coalCount + this.player.stoneCount + this.player.bombCount < coalCapacity) {
                for (const bomb of this.maze.bombNodes) {
                    if (!bomb.active) continue;
                    const bombWorldX = (bomb.x + 0.5) * this.maze.tileSize;
                    const bombWorldY = (bomb.y + 0.5) * this.maze.tileSize;
                    const dist = Math.hypot(this.player.x - bombWorldX, this.player.y - bombWorldY);
                    if (dist < 32 && !this.player.isHiding) {
                        bomb.active = false;
                        this.player.bombCount++;
                        window.soundEngine.playCoalPickup();
                        this.setWarning(
                            `БОМБА ПОДОБРАНА! СЛОТОВ: ${this.player.coalCount + this.player.stoneCount + this.player.bombCount}/${coalCapacity}`,
                            2000
                        );
                        this.updateHUD();
                        break;
                    }
                }
            }

            // Pick up items thrown onto the ground
            if (this.player.coalCount + this.player.stoneCount + this.player.bombCount < coalCapacity) {
                for (let i = this.droppedItems.length - 1; i >= 0; i--) {
                    const item = this.droppedItems[i];
                    const dist = Math.hypot(
                        this.player.x - item.x,
                        this.player.y - item.y
                    );
                    if (dist >= 32) continue;

                    if (this.player.isHiding) {
                        this.setWarning(`⚠️ ТЫ В ТЕНЯХ: НЕЛЬЗЯ ПОДНИМАТЬ ПРЕДМЕТЫ (ОТПУСТИ ${this.keyName(this.bindings.hide[0])})!`, 1200);
                        break;
                    }

                    if (item.type === 'stone') {
                        this.player.stoneCount++;
                        this.setWarning("КАМЕНЬ ПОДОБРАН С ЗЕМЛИ!", 1400);
                    } else if (item.type === 'bomb') {
                        this.player.bombCount++;
                        this.setWarning("БОМБА ПОДОБРАНА С ЗЕМЛИ!", 1400);
                    } else {
                        this.player.coalCount++;
                        this.setWarning("УГОЛЬ ПОДОБРАН С ЗЕМЛИ!", 1400);
                    }

                    this.droppedItems.splice(i, 1);
                    window.soundEngine.playCoalPickup();
                    this.updateHUD();

                    if (this.player.coalCount + this.player.stoneCount + this.player.bombCount >= coalCapacity) break;
                }
            }
        }

        // 1b. Pick up the level's extra-pockets upgrade
        for (const upgrade of this.maze.upgradeNodes) {
            if (!upgrade.active) continue;

            const upgradeX = (upgrade.x + 0.5) * this.maze.tileSize;
            const upgradeY = (upgrade.y + 0.5) * this.maze.tileSize;
            const distToUpgrade = Math.hypot(this.player.x - upgradeX, this.player.y - upgradeY);
            if (distToUpgrade < 32) {
                upgrade.active = false;
                this.player.pocketUpgradeCount++;
                window.soundEngine.playCoalPickup();
                const capacity = 1 + this.player.pocketUpgradeCount;
                this.setWarning(`🎒 РЮКЗАК УЛУЧШЕН! ТЕПЕРЬ ВМЕСТИМОСТЬ — ${capacity} КУСКА УГЛЯ!`, 2800);
                this.updateHUD();
                break;
            }
        }

        for (const upgrade of this.maze.staminaUpgradeNodes) {
            if (!upgrade.active) continue;

            const upgradeX = (upgrade.x + 0.5) * this.maze.tileSize;
            const upgradeY = (upgrade.y + 0.5) * this.maze.tileSize;
            if (Math.hypot(this.player.x - upgradeX, this.player.y - upgradeY) >= 32) continue;

            upgrade.active = false;
            this.player.maxStamina *= 2;
            this.player.stamina *= 2;
            this.player.staminaRecoveryMultiplier *= 2;
            window.soundEngine.playCoalPickup();
            this.setWarning(
                this.t('УЛУЧШЕНИЕ ВЫНОСЛИВОСТИ! МАКСИМУМ И ВОССТАНОВЛЕНИЕ +100%.'),
                2800
            );
            this.updateHUD();
            break;
        }

        for (const mapNode of this.maze.mapNodes) {
            if (!mapNode.active) continue;

            const mapX = (mapNode.x + 0.5) * this.maze.tileSize;
            const mapY = (mapNode.y + 0.5) * this.maze.tileSize;
            if (Math.hypot(this.player.x - mapX, this.player.y - mapY) >= 32) continue;
            if (this.player.isHiding) {
                this.setWarning(`⚠️ ТЫ В ТЕНЯХ: НЕЛЬЗЯ ПОДОБРАТЬ КАРТУ (ОТПУСТИ ${this.keyName(this.bindings.hide[0])})!`, 1400);
                break;
            }

            mapNode.active = false;
            this.player.hasMap = true;
            this.player.hasCompass = mapNode.kind === 'compass';
            window.soundEngine.playCoalPickup();
            this.setWarning(this.player.hasCompass
                ? 'КАРТА И КОМПАС ПОДОБРАНЫ! МОНСТР ОТМЕЧАЕТСЯ КРАСНОЙ ТОЧКОЙ.'
                : 'КАРТА ПОДОБРАНА! ОНА ПОКАЖЕТ ТОЛЬКО ЛАБИРИНТ И ВАШЕ МЕСТОПОЛОЖЕНИЕ.',
            2800);
            break;
        }

        // 2. Deposit Coal
        if (this.player.coalCount > 0) {
            const furnaceX = this.maze.furnacePos.x * this.maze.tileSize;
            const furnaceY = this.maze.furnacePos.y * this.maze.tileSize;
            const furnaceCenterX = furnaceX + this.maze.furnacePos.w * this.maze.tileSize / 2;
            const furnaceCenterY = furnaceY + this.maze.furnacePos.h * this.maze.tileSize / 2;
            const closestX = Math.max(furnaceX, Math.min(this.player.x, furnaceX + this.maze.furnacePos.w * this.maze.tileSize));
            const closestY = Math.max(furnaceY, Math.min(this.player.y, furnaceY + this.maze.furnacePos.h * this.maze.tileSize));
            const distToFurnace = Math.hypot(this.player.x - closestX, this.player.y - closestY);

            if (distToFurnace <= this.player.radius + 22) {
                this.player.coalCount--;
                this.coalInFurnace++;
                this.saveCoalCheckpoint();
                window.soundEngine.playFurnaceStoke();
                this.particleSystem.emitLevelExplosion(furnaceCenterX, furnaceCenterY);
                this.updateHUD();

                if (this.coalInFurnace >= this.coalNeeded) {
                    this.onLevelComplete();
                    return;
                } else {
                    this.setWarning(`УГОЛЬ В ПЕЧИ! ОСТАЛОСЬ: ${this.coalNeeded - this.coalInFurnace} ШТ.`, 2000);
                }
            }
        }

        // 3. Teleport Portals Interaction & FX
        if (this.maze && this.maze.teleports) {
            for (const tele of this.maze.teleports) {
                this.particleSystem.emitPortalIdle(tele.worldX, tele.worldY, tele.color);
            }

            if (this.player.teleportCooldown <= 0) {
                for (const tele of this.maze.teleports) {
                    const distToTele = Math.hypot(this.player.x - tele.worldX, this.player.y - tele.worldY);
                    if (distToTele < 26) {
                        const targetTele = this.maze.teleports[tele.targetIndex];
                        if (targetTele) {
                            window.soundEngine.playTeleport();

                            // Departure burst
                            this.particleSystem.emitPortalWarp(this.player.x, this.player.y, tele.color);

                            // Instant warp to linked portal
                            this.player.x = targetTele.worldX;
                            this.player.y = targetTele.worldY;
                            this.player.teleportCooldown = 2.0;

                            // Clear scent trail so monster is baffled at entrance portal
                            this.player.scentTrail = [];

                            // Arrival burst
                            this.particleSystem.emitPortalWarp(targetTele.worldX, targetTele.worldY, targetTele.color);
                            this.shakeAmount = 14;

                            this.setWarning(`🌀 ВЫ ПЕРЕМЕСТИЛИСЬ ЧЕРЕЗ ${tele.name}!`, 2200);
                            if (this.currentLevel >= 2) {
                                this.arcadePortalNoActionCount++;
                                if (this.arcadePortalNoActionCount >= 5) {
                                    this.unlockArcadeMode('portals');
                                }
                            }
                            break;
                        }
                    }
                }
            }
        }

        // 4. Distance & Dynamic Horror Atmosphere
        const distToMonster = Math.hypot(this.player.x - this.monster.x, this.player.y - this.monster.y);
        const maxDangerDist = 500;
        const danger = Math.max(0, 1 - distToMonster / maxDangerDist);
        const monsterOnOpeningRoute = Boolean(this.monster.openingRoute);

        // Heartbeat
        window.soundEngine.updateHeartbeat(monsterOnOpeningRoute ? 0 : danger);

        // Dynamic Music Chase Intensity
        let chaseIntensity = 0;
        if (!monsterOnOpeningRoute) {
            if (this.monster.state === MONSTER_STATES.CHARGING) {
                chaseIntensity = 1.0;
                this.shakeAmount = Math.max(this.shakeAmount, 6);
            } else if (this.monster.state === MONSTER_STATES.CHASE) {
                chaseIntensity = 0.85;
            } else if (this.monster.state === MONSTER_STATES.TRACKING) {
                chaseIntensity = 0.55;
            } else if (danger > 0.2) {
                chaseIntensity = danger * 0.7;
            }
        }
        window.soundEngine.setChaseIntensity(chaseIntensity);

        // Fear Vignette
        if (this.dom.fearVignette) {
            this.dom.fearVignette.style.opacity = (danger * 0.96).toFixed(2);
        }

        // Screen Glitch & Lantern Proximity Flicker
        if (this.wrapper) {
            if (danger > 0.65 || this.monster.state === MONSTER_STATES.CHARGING) {
                this.wrapper.classList.add('screen-glitch');
            } else {
                this.wrapper.classList.remove('screen-glitch');
            }
        }
        // 4. Monster Catches Player -> BONE-CHILLING JUMPSCARE!
        const catchDist = this.player.radius + this.monster.radius + 2;
        if (distToMonster < catchDist) {
            this.triggerJumpscare();
            return;
        }

        // Smooth Camera Follow + Screen Shake
        const targetCamX = this.player.x - this.canvas.width / 2;
        const targetCamY = this.player.y - this.canvas.height / 2;
        this.camera.x += (targetCamX - this.camera.x) * 0.12;
        this.camera.y += (targetCamY - this.camera.y) * 0.12;

        if (this.shakeAmount > 0) {
            this.camera.x += (Math.random() - 0.5) * this.shakeAmount;
            this.camera.y += (Math.random() - 0.5) * this.shakeAmount;
        }

        // HUD Stamina
        if (this.dom.staminaFill) {
            this.dom.staminaFill.style.width = `${(this.player.stamina / this.player.maxStamina) * 100}%`;
        }
    }

    updateSpikeTraps(dt) {
        for (const trap of this.maze.spikeTraps) {
            if (trap.kind !== 'automatic') continue;

            if (trap.phase === 'arming' || trap.phase === 'raised') {
                trap.timer -= dt;
                if (trap.timer <= 0) {
                    if (trap.phase === 'arming') {
                        trap.phase = 'raised';
                        trap.raised = true;
                        trap.timer = 3;
                        window.soundEngine.playTrapTrigger();
                        this.monster.reportNoise(trap.worldX, trap.worldY, 'ШИПЫ');
                    } else {
                        trap.phase = 'hidden';
                        trap.raised = false;
                        trap.timer = 0;
                    }
                }
            }

            const playerOnTrap = Math.hypot(
                this.player.x - trap.worldX,
                this.player.y - trap.worldY
            ) <= this.player.radius + 10;
            const monsterOnTrap = Math.hypot(
                this.monster.x - trap.worldX,
                this.monster.y - trap.worldY
            ) <= this.monster.radius + 10;
            const occupied = playerOnTrap || monsterOnTrap;

            if (!occupied) trap.occupied = false;
            if (occupied && !trap.occupied && trap.phase === 'hidden') {
                trap.occupied = true;
                trap.phase = 'arming';
                trap.timer = 1.5;
            } else if (occupied) {
                trap.occupied = true;
            }
        }
    }

    activateNearbyLever() {
        const nearbyLever = this.maze.levers.reduce((nearest, lever) => {
            const distance = Math.hypot(this.player.x - lever.worldX, this.player.y - lever.worldY);
            return distance <= this.player.radius + 25 &&
                (!nearest || distance < nearest.distance)
                ? { lever, distance }
                : nearest;
        }, null);

        if (!nearbyLever) {
            this.setWarning("Рядом нет рычага.", 1600);
            return;
        }

        const trap = this.maze.spikeTraps[nearbyLever.lever.trapId];
        if (!trap) {
            this.setWarning("Этот рычаг не связан с ловушкой.", 1600);
            return;
        }

        trap.raised = !trap.raised;
        window.soundEngine.playTrapTrigger();
        this.monster.reportNoise(this.player.x, this.player.y, 'РЫЧАГ');
        this.setWarning(trap.raised ? "Шипы подняты!" : "Шипы убраны.", 1600);
    }

    // --- FULLSCREEN TERRIFYING JUMPSCARE SEQUENCE ---
    triggerJumpscare() {
        this.state = 'JUMPSCARE';
        window.soundEngine.setChaseIntensity(0);
        window.soundEngine.playJumpscare();

        const h2 = this.dom.gameoverModal.querySelector('h2');
        const p = this.dom.gameoverModal.querySelector('p');
        if (h2) h2.textContent = this.t('МОНСТР ПОЙМАЛ ВАС');
        if (p) p.textContent = this.t('Огонь в печи угас, и тень поглотила вашу душу...');

        // Show terrifying jumpscare overlay with roaring image
        if (this.dom.jumpscareOverlay) {
            this.dom.jumpscareOverlay.classList.add('active');
        }

        // Violent screen rumble
        this.shakeAmount = 25;

        // Transition to Game Over screen after 1.8 seconds of pure panic
        setTimeout(() => {
            if (this.dom.jumpscareOverlay) {
                this.dom.jumpscareOverlay.classList.remove('active');
            }
            if (this.wrapper) {
                this.wrapper.classList.remove('screen-glitch');
            }
            this.state = 'GAMEOVER';
            this.dom.restartBtn.textContent = this.restartButtonLabel();
            this.dom.gameoverModal.classList.remove('hidden');
        }, 1800);
    }

    onLevelComplete() {
        window.soundEngine.setChaseIntensity(0);
        window.soundEngine.playLevelUp();

        if (this.arcadeMode) {
            this.state = 'VICTORY';
            this.dom.victoryTitle.textContent = this.t('МИНИ-ИГРА ПРОЙДЕНА!');
            this.dom.victorySubtitle.textContent = this.t('ОБЫЧНАЯ ЦЕЛЬ ВЫПОЛНЕНА');
            this.dom.victoryText.textContent = this.t('Вы собрали весь уголь и разожгли печь.');
            this.dom.optionalLevelBtn.classList.add('hidden');
            this.dom.victoryRestartBtn.textContent = this.t('ВЕРНУТЬСЯ В АРКАДУ');
            this.dom.victoryModal.classList.remove('hidden');
            return;
        }

        if (this.currentLevel === 5) this.unlockArcadeMode('ak47');
        if (this.currentLevel === 6) this.unlockArcadeMode('grenade');

        if (this.currentLevel === this.maxLevel) {
            this.progress.finished = true;
            this.progress.checkpointLevel = 1;
            this.progress.checkpointCoal = 0;
        } else {
            this.progress.unlockedLevel = Math.max(this.progress.unlockedLevel, this.currentLevel + 1);
            this.progress.checkpointLevel = this.currentLevel + 1;
            this.progress.checkpointCoal = 0;
            this.progress.finished = false;
        }
        this.saveGameData();
        this.refreshStartButton();

        if (this.currentLevel === this.maxLevel) {
            this.startEndingCutscene();
            return;
        }

        if (this.currentLevel === 5) {
            this.state = 'VICTORY';
            this.dom.victoryTitle.textContent = this.t("ВЫ СБЕЖАЛИ ИЗ ЛАБИРИНТА");
            this.dom.victorySubtitle.textContent = this.t("НО МОНСТР ОСТАЛСЯ В ЖИВЫХ");
            this.dom.victoryText.textContent = this.t("Вы сбежали из лабиринта, но монстр остался в живых.");
            this.dom.optionalLevelBtn.classList.remove('hidden');
            this.dom.victoryRestartBtn.textContent = this.t("ИГРАТЬ ЗАНОВО");
            this.dom.victoryModal.classList.remove('hidden');
            return;
        }

        this.state = 'LEVEL_UP';
        const nextConfig = this.levelData[this.currentLevel + 1];
        this.dom.levelModalTitle.textContent = this.t('ПЕЧЬ РАЗОЖЖЕНА!');
        this.dom.levelModalAbility.textContent = this.t(nextConfig.abilityName);
        this.dom.levelModalDesc.textContent = this.t(nextConfig.abilityDesc);
        this.dom.levelModal.classList.remove('hidden');
    }

    startEndingCutscene() {
        this.state = 'CUTSCENE';
        this.dom.victoryModal.classList.add('hidden');
        this.dom.optionalLevelBtn.classList.add('hidden');
        this.dom.cutsceneCaption.textContent = this.t("Земля дрожит. Стены лабиринта начинают рушиться...");
        this.dom.cutsceneScene.className = 'cutscene-scene collapse';
        this.dom.endingCutscene.classList.remove('hidden');

        const scenes = [
            { phase: 'collapse', caption: "Земля дрожит. Стены лабиринта начинают рушиться..." },
            { phase: 'monster-fade', caption: "Монстр исчезает вместе с тенями и обломками." },
            { phase: 'vanish', caption: "Лабиринт исчезает. Вы исчезаете вместе с ним..." }
        ];
        let sceneIndex = 0;

        const advanceScene = () => {
            sceneIndex++;
            if (sceneIndex >= scenes.length) {
                this.finishEndingCutscene();
                return;
            }

            const scene = scenes[sceneIndex];
            this.dom.cutsceneScene.className = `cutscene-scene ${scene.phase}`;
            this.dom.cutsceneCaption.textContent = this.t(scene.caption);
            this.cutsceneTimeout = setTimeout(advanceScene, 2800);
        };

        this.cutsceneTimeout = setTimeout(advanceScene, 2800);
    }

    finishEndingCutscene() {
        clearTimeout(this.cutsceneTimeout);
        this.cutsceneTimeout = null;
        this.dom.endingCutscene.classList.add('hidden');
        this.state = 'VICTORY';
        this.dom.victoryTitle.textContent = this.t("ПОБЕДА?");
        this.dom.victorySubtitle.textContent = this.t("ЛАБИРИНТ ИСЧЕЗ");
        this.dom.victoryText.textContent = this.t("Монстр исчез вместе с лабиринтом, и вы вместе с ним... Победа?");
        this.dom.optionalLevelBtn.classList.add('hidden');
        this.dom.victoryRestartBtn.textContent = this.t("ИГРАТЬ ЗАНОВО");
        this.dom.victoryModal.classList.remove('hidden');
    }

    renderTutorial() {
        const canvas = this.dom.tutorialCanvas;
        const ctx = canvas.getContext('2d');
        const t = this.tutorial;
        if (!t) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#08050b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let y = 0; y < 13; y++) {
            for (let x = 0; x < 13; x++) {
                const px = x * t.tileSize;
                const py = y * t.tileSize;
                if (t.grid[y][x] === 1) {
                    const metalWall = t.maze.monsterTunnelWalls.has(`${x},${y}`);
                    ctx.fillStyle = metalWall ? '#52616b' : '#1b1021';
                    ctx.fillRect(px, py, t.tileSize, t.tileSize);
                    ctx.strokeStyle = metalWall ? '#c1cbd2' : '#09040d';
                    ctx.strokeRect(px + 1, py + 1, t.tileSize - 2, t.tileSize - 2);
                    ctx.fillStyle = metalWall ? '#aab6bd' : '#2b1735';
                    ctx.fillRect(px, py, t.tileSize, 3);
                    if (metalWall) {
                        ctx.fillStyle = '#35414a';
                        ctx.fillRect(px + 5, py + t.tileSize / 2 - 2, t.tileSize - 10, 4);
                        ctx.fillStyle = '#d5dde1';
                        for (const [boltX, boltY] of [
                            [7, 7],
                            [t.tileSize - 7, 7],
                            [7, t.tileSize - 7],
                            [t.tileSize - 7, t.tileSize - 7]
                        ]) {
                            ctx.beginPath();
                            ctx.arc(px + boltX, py + boltY, 2, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                    if (t.maze.monsterTunnelCells.has(`${x},${y}`)) {
                        ctx.fillStyle = 'rgba(190, 25, 45, 0.32)';
                        ctx.fillRect(px, py, t.tileSize, t.tileSize);
                        ctx.strokeStyle = '#f04457';
                        ctx.lineWidth = 3;
                        ctx.strokeRect(px + 3, py + 3, t.tileSize - 6, t.tileSize - 6);
                        ctx.fillStyle = '#ff4356';
                        ctx.fillRect(px + 7, py + t.tileSize / 2 - 2, t.tileSize - 14, 4);
                    }
                } else if (t.grid[y][x] === 2) {
                    ctx.fillStyle = '#1b1021';
                    ctx.fillRect(px, py, t.tileSize, t.tileSize);
                    ctx.strokeStyle = '#09040d';
                    ctx.strokeRect(px + 1, py + 1, t.tileSize - 2, t.tileSize - 2);
                    ctx.fillStyle = '#2b1735';
                    ctx.fillRect(px, py, t.tileSize, 3);
                    ctx.strokeStyle = '#000000';
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.moveTo(px + 9, py + 5);
                    ctx.lineTo(px + 18, py + 15);
                    ctx.lineTo(px + 13, py + 25);
                    ctx.lineTo(px + 22, py + 32);
                    ctx.moveTo(px + 18, py + 15);
                    ctx.lineTo(px + 30, py + 12);
                    ctx.moveTo(px + 13, py + 25);
                    ctx.lineTo(px + 6, py + 34);
                    ctx.stroke();
                } else {
                    ctx.fillStyle = '#100914';
                    ctx.fillRect(px, py, t.tileSize, t.tileSize);
                    ctx.strokeStyle = '#1b1020';
                    ctx.strokeRect(px, py, t.tileSize, t.tileSize);
                }
            }
        }

        if (t.visible.furnace) {
            const fx = 11 * t.tileSize;
            const fy = 11 * t.tileSize;
            ctx.fillStyle = '#25100b';
            ctx.fillRect(fx, fy, 2 * t.tileSize, 2 * t.tileSize);
            ctx.strokeStyle = '#ff5500';
            ctx.lineWidth = 3;
            ctx.strokeRect(fx + 4, fy + 4, 2 * t.tileSize - 8, 2 * t.tileSize - 8);
            ctx.fillStyle = '#b84718';
            ctx.fillRect(fx + 14, fy + 14, 68, 68);
            ctx.fillStyle = '#ffb000';
            ctx.shadowBlur = 18;
            ctx.shadowColor = '#ff5500';
            ctx.beginPath();
            ctx.moveTo(fx + 48, fy + 74);
            ctx.quadraticCurveTo(fx + 28, fy + 48, fx + 48, fy + 28);
            ctx.quadraticCurveTo(fx + 68, fy + 48, fx + 48, fy + 74);
            ctx.fill();
            ctx.shadowBlur = 0;
        }

        const drawNode = (item, color, glow, drawShape) => {
            if (!item.active) return;
            const x = (item.x + 0.5) * t.tileSize;
            const y = (item.y + 0.5) * t.tileSize;
            ctx.save();
            ctx.translate(x, y);
            ctx.shadowBlur = 12;
            ctx.shadowColor = glow;
            ctx.fillStyle = color;
            drawShape(ctx);
            ctx.restore();
        };

        t.coalNodes.forEach(item => drawNode(item, '#171719', '#ff5500', ctx => {
            ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#ff5500';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-5,-3); ctx.lineTo(2,1); ctx.lineTo(6,-4); ctx.stroke();
        }));
        t.stoneNodes.forEach(item => drawNode(item, '#9aa8ad', '#d6eff5', ctx => {
            ctx.beginPath(); ctx.moveTo(-9, 7); ctx.lineTo(-5,-8); ctx.lineTo(7,-6); ctx.lineTo(9,6); ctx.closePath(); ctx.fill();
        }));
        t.bombNodes.forEach(item => drawNode(item, '#202020', '#ff5500', ctx => {
            ctx.beginPath(); ctx.arc(0, 2, 10, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#a16b46';
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(3,-7); ctx.quadraticCurveTo(7,-13,11,-10); ctx.stroke();
            ctx.fillStyle = '#ffcc00';
            ctx.beginPath(); ctx.arc(11,-10,2.5,0,Math.PI*2); ctx.fill();
        }));

        if (t.visible.map && t.mapNode.active) {
            drawNode(t.mapNode, '#d7c18a', '#ff4638', ctx => {
                ctx.fillRect(-10, -8, 20, 16);
                ctx.strokeStyle = '#553c26';
                ctx.lineWidth = 2;
                ctx.strokeRect(-10, -8, 20, 16);
                ctx.beginPath();
                ctx.moveTo(-5, 3); ctx.lineTo(-1, -3); ctx.lineTo(3, 2); ctx.lineTo(7, -4);
                ctx.stroke();
                ctx.fillStyle = '#e73c32';
                ctx.beginPath(); ctx.arc(5, -2, 2, 0, Math.PI * 2); ctx.fill();
            });
        }

        if (t.visible.upgrade && t.upgrade.active) {
            drawNode({ ...t.upgrade, active: true }, '#66c84d', '#98ff78', ctx => {
                ctx.fillRect(-10, -10, 20, 20);
            });
        }

        if (t.visible.portal) for (const portal of t.portals) {
            const x = (portal.x + 0.5) * t.tileSize;
            const y = (portal.y + 0.5) * t.tileSize;
            ctx.strokeStyle = portal.color;
            ctx.shadowBlur = 14;
            ctx.shadowColor = '#a64cff';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.stroke();
            ctx.shadowBlur = 0;
        }

        if (t.visible.trap) {
            const trapX = (t.trap.x + 0.5) * t.tileSize;
            const trapY = (t.trap.y + 0.5) * t.tileSize;
            ctx.fillStyle = t.trap.raised ? '#c7a25a' : '#55505a';
            ctx.beginPath(); ctx.arc(trapX, trapY, 12, 0, Math.PI*2); ctx.fill();
            ctx.strokeStyle = t.trap.raised ? '#ffe19a' : '#77727a';
            ctx.lineWidth = 2;
            ctx.stroke();
            for (let i=0;i<8;i++) {
                const a=i*Math.PI/4;
                ctx.beginPath(); ctx.moveTo(trapX+Math.cos(a)*9,trapY+Math.sin(a)*9);
                ctx.lineTo(trapX+Math.cos(a)*16,trapY+Math.sin(a)*16); ctx.stroke();
            }

            const leverX = (t.lever.x + 0.5) * t.tileSize;
            const leverY = (t.lever.y + 0.5) * t.tileSize;
            ctx.fillStyle = '#b58b49';
            ctx.beginPath(); ctx.arc(leverX, leverY, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#e6d0a1';
            ctx.save();
            ctx.translate(leverX, leverY);
            ctx.rotate(t.trap.raised ? 0.7 : -0.7);
            ctx.fillRect(-2,-16,4,16);
            ctx.restore();
        }

        for (const item of t.dropped) {
            ctx.fillStyle = item.type === 'stone' ? '#9aa8ad' : item.type === 'bomb' ? '#202020' : '#171719';
            ctx.beginPath(); ctx.arc(item.x, item.y, item.type === 'bomb' ? 10 : 8, 0, Math.PI * 2); ctx.fill();
        }

        for (const p of t.projectiles) {
            ctx.fillStyle = p.type === 'stone' ? '#9aa8ad' : p.type === 'bomb' ? '#202020' : '#171719';
            ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
        }

        t.particles.draw(ctx);
        t.player.draw(ctx);
        if (this.isAimingWithItem(t.player, 'tutorial')) {
            this.renderAimRay(
                ctx,
                t.player,
                { x: 0, y: 0 },
                { x: t.mouseX, y: t.mouseY },
                t.maze
            );
            if (t.player.selectedItem === 'bomb') {
                this.renderBombBlastPreview(
                    ctx,
                    t.player,
                    { x: 0, y: 0 },
                    { x: t.mouseX, y: t.mouseY },
                    t.maze
                );
            }
        }

        if (t.visible.monster) {
            t.monster.draw(ctx);
        }

        ctx.fillStyle = '#e0d0c0';
        ctx.font = '16px Roboto';
        ctx.fillText(this.t(`Рюкзак: камень ${t.inventory.stone} | уголь ${t.inventory.coal} | бомба ${t.inventory.bomb}`), 12, 20);
        ctx.fillText(this.t(`Уголь в печи: ${t.coalInFurnace}`), 12, 42);
        ctx.fillText(this.t(t.monster.stunTimer > 0
            ? `Монстр оглушён: ${t.monster.stunTimer.toFixed(1)}с`
            : 'Монстр активен'), 12, 64);

        if (t.player.hasMap) {
            this.drawMiniMap(
                ctx,
                t.maze,
                t.player,
                t.monster,
                4,
                canvas.width - 132,
                8,
                118
            );
        }

        if (t.failureMessage) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#ff6a3d';
            ctx.font = 'bold 22px Roboto';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.t(t.failureMessage), canvas.width / 2, canvas.height / 2 - 12, canvas.width - 40);
            ctx.fillStyle = '#f3e7d8';
            ctx.font = '15px Roboto';
            ctx.fillText(this.t('Сбросьте карту или перейдите к следующему шагу.'), canvas.width / 2, canvas.height / 2 + 24);
            ctx.textAlign = 'start';
            ctx.textBaseline = 'alphabetic';
        }
    }

    // --- RENDER PIPELINE ---
    render() {
        if (this.state === 'TUTORIAL') {
            this.renderTutorial();
            return;
        }
        this.ctx.fillStyle = '#030105';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        if (!this.maze || !this.player) return;

        this.ctx.save();
        this.ctx.translate(-this.camera.x, -this.camera.y);

        // 1. Maze Floor & Walls
        this.renderMaze(this.ctx);

        // 2. Props (Jack-o'-lanterns, Skulls, Wall Eyes, Blood Stains)
        this.renderProps(this.ctx);

        // 3. Traps
        this.renderTraps(this.ctx);
        this.renderSpikeTraps(this.ctx);

        // 4. Teleport Portals
        this.renderTeleports(this.ctx);

        // 5. Coal Nodes
        this.renderCoalNodes(this.ctx);
        this.renderStoneNodes(this.ctx);
        this.renderBombNodes(this.ctx);
        this.renderDroppedItems(this.ctx);
        this.renderThrownItems(this.ctx);

        // 6. Extra Pockets Upgrade
        this.renderPocketUpgrades(this.ctx);
        this.renderStaminaUpgrades(this.ctx);
        this.renderMapNodes(this.ctx);

        // 7. Furnace
        this.renderFurnace(this.ctx);

        // 8. Particles (Fog, Embers, Smoke, Scent, Blood)
        this.particleSystem.draw(this.ctx);

        // 9. Player
        this.player.draw(this.ctx);

        // 10. Monster Body & Writhing Tentacles
        this.monster.draw(this.ctx);
        this.renderArcadeEffects(this.ctx);

        this.ctx.restore();

        // 11. Dynamic 2D Lighting Mask
        this.renderLighting();

        // 12. Aim ray, clipped at the first wall
        if (this.isAimingWithItem(this.player, 'game')) {
            this.renderAimRay();
            if (this.player.selectedItem === 'bomb') {
                this.renderBombBlastPreview();
            }
        }

        // 13. Monster Glowing Eyes Piercing the Darkness!
        this.renderMonsterEyesGlow();
        this.renderTeleportTarget();
        this.renderMiniMap();
    }

    getAimRayEnd(
        player = this.player,
        mouseWorldPos = this.mouseWorldPos,
        maze = this.maze,
        maxRayDistance = Infinity
    ) {
        const dx = mouseWorldPos.x - player.x;
        const dy = mouseWorldPos.y - player.y;
        const length = Math.hypot(dx, dy);
        const directionX = length > 0 ? dx / length : Math.cos(player.angle);
        const directionY = length > 0 ? dy / length : Math.sin(player.angle);
        const maxDistance = Math.min(maxRayDistance, Math.hypot(
            maze.cols * maze.tileSize,
            maze.rows * maze.tileSize
        ));
        const step = Math.max(2, maze.tileSize / 12);
        let distance = 0;

        for (let sample = step; sample <= maxDistance; sample += step) {
            const x = player.x + directionX * sample;
            const y = player.y + directionY * sample;
            if (maze.isWall(
                Math.floor(x / maze.tileSize),
                Math.floor(y / maze.tileSize)
            )) {
                break;
            }
            distance = sample;
        }

        return {
            x: player.x + directionX * distance,
            y: player.y + directionY * distance
        };
    }

    renderAimRay(
        ctx = this.ctx,
        player = this.player,
        camera = this.camera,
        mouseWorldPos = this.mouseWorldPos,
        maze = this.maze
    ) {
        const end = this.getAimRayEnd(player, mouseWorldPos, maze);
        const startX = player.x - camera.x;
        const startY = player.y - camera.y;
        const endX = end.x - camera.x;
        const endY = end.y - camera.y;
        const gradient = ctx.createLinearGradient(startX, startY, endX, endY);
        gradient.addColorStop(0, 'rgba(255, 220, 130, 0.18)');
        gradient.addColorStop(1, 'rgba(255, 220, 130, 0.75)');

        ctx.save();
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 2;
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#ffbd55';
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.restore();
    }

    renderBombBlastPreview(
        ctx = this.ctx,
        player = this.player,
        camera = this.camera,
        mouseWorldPos = this.mouseWorldPos,
        maze = this.maze
    ) {
        const bombRange = 20 + 520 * 1.8;
        const blastCenter = this.getAimRayEnd(player, mouseWorldPos, maze, bombRange);
        const centerColumn = Math.floor(blastCenter.x / maze.tileSize);
        const centerRow = Math.floor(blastCenter.y / maze.tileSize);
        const left = (centerColumn - 1) * maze.tileSize - camera.x;
        const top = (centerRow - 1) * maze.tileSize - camera.y;
        const zoneSize = maze.tileSize * 3;

        ctx.save();
        ctx.fillStyle = 'rgba(255, 24, 24, 0.2)';
        ctx.strokeStyle = 'rgba(255, 70, 70, 0.9)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.fillRect(left, top, zoneSize, zoneSize);
        ctx.strokeRect(left, top, zoneSize, zoneSize);
        ctx.restore();
    }

    renderTeleportTarget() {
        if (!this.monster.teleportTarget) return;
        const x = this.monster.teleportTarget.x - this.camera.x;
        const y = this.monster.teleportTarget.y - this.camera.y;
        const pulse = 10 + Math.sin(performance.now() * 0.02) * 3;

        this.ctx.save();
        this.ctx.strokeStyle = '#ff3030';
        this.ctx.fillStyle = 'rgba(255, 20, 20, 0.16)';
        this.ctx.shadowBlur = 18;
        this.ctx.shadowColor = '#ff1010';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(x, y, pulse, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.stroke();
        this.ctx.beginPath();
        this.ctx.moveTo(x - pulse - 5, y);
        this.ctx.lineTo(x + pulse + 5, y);
        this.ctx.moveTo(x, y - pulse - 5);
        this.ctx.lineTo(x, y + pulse + 5);
        this.ctx.stroke();
        this.ctx.restore();
    }

    renderTraps(ctx) {
        const now = performance.now() * 0.003;

        for (const trap of this.maze.traps) {
            const pulse = 0.75 + Math.sin(now + trap.x) * 0.15;
            ctx.save();
            ctx.translate(trap.worldX, trap.worldY);
            ctx.globalAlpha = trap.armed ? pulse : 0.55;
            const isMonsterTrap = trap.owner === 'monster';
            ctx.strokeStyle = trap.armed ? (isMonsterTrap ? '#b765db' : '#a84a35') : '#77727a';
            ctx.fillStyle = trap.armed ? (isMonsterTrap ? '#281a30' : '#38201d') : '#242126';
            ctx.lineWidth = 2;
            ctx.shadowBlur = trap.armed ? 7 : 0;
            ctx.shadowColor = isMonsterTrap ? '#8a36ad' : '#b42c1c';

            ctx.beginPath();
            ctx.arc(0, 0, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            for (let i = 0; i < 8; i++) {
                const angle = (i * Math.PI) / 4;
                ctx.beginPath();
                ctx.moveTo(Math.cos(angle) * 9, Math.sin(angle) * 9);
                ctx.lineTo(Math.cos(angle) * 16, Math.sin(angle) * 16);
                ctx.stroke();
            }

            ctx.shadowBlur = 0;
            ctx.beginPath();
            if (trap.armed) {
                ctx.moveTo(-5, -4);
                ctx.lineTo(0, 0);
                ctx.lineTo(5, -4);
                ctx.moveTo(-5, 4);
                ctx.lineTo(0, 0);
                ctx.lineTo(5, 4);
            } else {
                ctx.moveTo(-5, -5);
                ctx.lineTo(5, 5);
                ctx.moveTo(5, -5);
                ctx.lineTo(-5, 5);
            }
            ctx.stroke();
            if (!trap.armed && trap.claimProgress > 0) {
                const progress = Math.min(1, trap.claimProgress / this.trapClaimDuration);
                ctx.strokeStyle = '#7dffae';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    renderSpikeTraps(ctx) {
        const now = performance.now() * 0.006;
        const tileSize = this.maze.tileSize;

        for (const trap of this.maze.spikeTraps) {
            ctx.save();
            ctx.translate(trap.worldX, trap.worldY);
            const stateColor = trap.kind === 'lever'
                ? (trap.raised ? '#d74c42' : '#8bd18a')
                : (trap.phase === 'arming' ? '#d88a32' : '#68616b');
            ctx.fillStyle = trap.kind === 'lever'
                ? (trap.raised ? 'rgba(215, 76, 66, 0.16)' : 'rgba(139, 209, 138, 0.12)')
                : '#17151a';
            ctx.strokeStyle = stateColor;
            ctx.lineWidth = 2;
            ctx.shadowColor = stateColor;
            ctx.shadowBlur = trap.kind === 'lever' ? 8 : 0;
            ctx.fillRect(-tileSize * 0.38, -tileSize * 0.38, tileSize * 0.76, tileSize * 0.76);
            ctx.strokeRect(-tileSize * 0.38, -tileSize * 0.38, tileSize * 0.76, tileSize * 0.76);

            if (trap.phase === 'arming') {
                ctx.shadowBlur = 0;
                ctx.globalAlpha = 0.5 + Math.sin(now) * 0.35;
                ctx.strokeStyle = '#ffae45';
                ctx.lineWidth = 3;
                ctx.strokeRect(-tileSize * 0.32, -tileSize * 0.32, tileSize * 0.64, tileSize * 0.64);
            }

            if (trap.raised) {
                ctx.fillStyle = trap.kind === 'lever' ? stateColor : '#c9c3cf';
                ctx.strokeStyle = trap.kind === 'lever' ? stateColor : '#f2d8ff';
                ctx.shadowColor = trap.kind === 'lever' ? stateColor : '#bb79df';
                ctx.shadowBlur = 8;
                for (let row = -1; row <= 1; row++) {
                    for (let col = -1; col <= 1; col++) {
                        const x = col * 10;
                        const y = row * 10;
                        ctx.beginPath();
                        ctx.moveTo(x - 4, y + 5);
                        ctx.lineTo(x, y - 6);
                        ctx.lineTo(x + 4, y + 5);
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();
                    }
                }
            } else {
                ctx.fillStyle = trap.kind === 'lever' ? stateColor : '#77717b';
                for (let i = -1; i <= 1; i++) {
                    ctx.fillRect(i * 11 - 3, -2, 6, 4);
                }
            }
            ctx.restore();
        }

        for (const lever of this.maze.levers) {
            const trap = this.maze.spikeTraps[lever.trapId];
            if (!trap) continue;

            ctx.save();
            ctx.translate(lever.worldX, lever.worldY);
            ctx.fillStyle = '#30271f';
            ctx.strokeStyle = '#d5a35b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = trap.raised ? '#d74c42' : '#8bd18a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(trap.raised ? 4 : -4, trap.raised ? -15 : -12);
            ctx.stroke();

            if (Math.hypot(this.player.x - lever.worldX, this.player.y - lever.worldY) <= this.player.radius + 32) {
                ctx.fillStyle = '#fff1c4';
                ctx.font = 'bold 12px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('E', 0, 22);
            }
            ctx.restore();
        }
    }

    renderMaze(ctx) {
        const ts = this.maze.tileSize;
        const minX = Math.max(0, Math.floor(this.camera.x / ts));
        const maxX = Math.min(this.maze.cols - 1, Math.floor((this.camera.x + this.canvas.width) / ts) + 1);
        const minY = Math.max(0, Math.floor(this.camera.y / ts));
        const maxY = Math.min(this.maze.rows - 1, Math.floor((this.camera.y + this.canvas.height) / ts) + 1);

        for (let y = minY; y <= maxY; y++) {
            for (let x = minX; x <= maxX; x++) {
                const px = x * ts;
                const py = y * ts;

                if (this.maze.grid[y][x] === 1 || this.maze.grid[y][x] === 2) {
                    const wallKey = `${x},${y}`;
                    const metalWall = this.maze.monsterTunnelWalls.has(wallKey);
                    const fragile = this.maze.grid[y][x] === 2 && !metalWall;
                    // Dungeon Stone Wall
                    ctx.fillStyle = metalWall
                        ? '#52616b'
                        : (this.highContrastWalls ? '#77717d' : '#180f1e');
                    ctx.fillRect(px, py, ts, ts);

                    // Wall Brick Details
                    ctx.strokeStyle = metalWall
                        ? '#c1cbd2'
                        : this.highContrastWalls ? '#e5dce9' : '#0a050f';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(px + 1, py + 1, ts - 2, ts - 2);

                    // Highlight top edge
                    ctx.fillStyle = metalWall
                        ? '#aab6bd'
                        : this.highContrastWalls ? '#f5e8c9' : '#2b1735';
                    ctx.fillRect(px, py, ts, 3);

                    if (metalWall) {
                        ctx.fillStyle = '#35414a';
                        ctx.fillRect(px + 5, py + ts / 2 - 2, ts - 10, 4);
                        ctx.fillStyle = '#d5dde1';
                        for (const [boltX, boltY] of [
                            [7, 7],
                            [ts - 7, 7],
                            [7, ts - 7],
                            [ts - 7, ts - 7]
                        ]) {
                            ctx.beginPath();
                            ctx.arc(px + boltX, py + boltY, 2, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }

                    if (fragile) {
                        ctx.strokeStyle = '#000000';
                        ctx.lineWidth = 4;
                        ctx.beginPath();
                        ctx.moveTo(px + 9, py + 5);
                        ctx.lineTo(px + 18, py + 15);
                        ctx.lineTo(px + 13, py + 25);
                        ctx.lineTo(px + 22, py + 32);
                        ctx.moveTo(px + 18, py + 15);
                        ctx.lineTo(px + 30, py + 12);
                        ctx.moveTo(px + 13, py + 25);
                        ctx.lineTo(px + 6, py + 34);
                        ctx.stroke();
                    }

                    const tunnelOrientation = this.maze.monsterTunnelCells.get(wallKey);
                    if (tunnelOrientation) {
                        ctx.fillStyle = 'rgba(190, 25, 45, 0.32)';
                        ctx.fillRect(px, py, ts, ts);
                        ctx.strokeStyle = '#f04457';
                        ctx.lineWidth = 3;
                        ctx.strokeRect(px + 3, py + 3, ts - 6, ts - 6);
                        ctx.fillStyle = '#ff4356';
                        if (tunnelOrientation === 'horizontal') {
                            ctx.fillRect(px + 7, py + ts / 2 - 2, ts - 14, 4);
                        } else {
                            ctx.fillRect(px + ts / 2 - 2, py + 7, 4, ts - 14);
                        }
                    }
                } else {
                    const room = this.maze.isRoomFloor(x, y);
                    if (room) {
                        ctx.fillStyle = ROOM_FLOOR_COLORS[room.type] || '#18131c';
                        ctx.fillRect(px, py, ts, ts);
                        ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px, py, ts, ts);

                        const detailColor = ROOM_DETAIL_COLORS[room.type] || '#74636f';
                        const detailVariant = (x * 17 + y * 31 + room.id * 13) % 3;
                        ctx.strokeStyle = detailColor;
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                        ctx.moveTo(px + 8, py + 12 + detailVariant * 2);
                        ctx.lineTo(px + 13, py + 15 + detailVariant * 2);
                        ctx.lineTo(px + 11, py + 20 + detailVariant * 2);
                        ctx.stroke();

                        ctx.fillStyle = detailColor;
                        ctx.fillRect(px + 6 + (x * 7 + y * 11) % 7, py + 6 + (x * 13 + y * 5) % 7, 2, 2);
                        ctx.fillRect(px + 36 + (x * 5 + y * 3) % 6, py + 34 + (x * 11 + y * 7) % 7, 2, 2);
                    } else {
                        // Standard Dungeon Stone Floor
                        ctx.fillStyle = '#0c0712';
                        ctx.fillRect(px, py, ts, ts);

                        // Cobblestone grid line
                        ctx.strokeStyle = '#140c1d';
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px, py, ts, ts);
                    }
                }
            }
        }
    }

    renderFurnace(ctx) {
        const ts = this.maze.tileSize;
        const fx = this.maze.furnacePos.x * ts;
        const fy = this.maze.furnacePos.y * ts;
        const fw = this.maze.furnacePos.w * ts;
        const fh = this.maze.furnacePos.h * ts;

        ctx.fillStyle = '#2b1010';
        ctx.fillRect(fx, fy, fw, fh);
        ctx.strokeStyle = '#5a1d1d';
        ctx.lineWidth = 3;
        ctx.strokeRect(fx, fy, fw, fh);

        ctx.fillStyle = '#060000';
        ctx.fillRect(fx + 12, fy + 16, fw - 24, fh - 24);

        const fireGlow = 0.8 + Math.sin(performance.now() * 0.008) * 0.2;
        ctx.fillStyle = `rgba(255, 80, 0, ${fireGlow})`;
        ctx.shadowBlur = 24;
        ctx.shadowColor = '#ff2200';
        ctx.fillRect(fx + 16, fy + 24, fw - 32, fh - 36);

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 3;
        for (let gx = fx + 22; gx < fx + fw - 20; gx += 12) {
            ctx.beginPath();
            ctx.moveTo(gx, fy + 20);
            ctx.lineTo(gx, fy + fh - 14);
            ctx.stroke();
        }
    }

    renderProps(ctx) {
        const ts = this.maze.tileSize;
        const now = performance.now() * 0.005;

        // Jack-o'-lanterns
        for (const pumpkin of this.maze.jackOLanterns) {
            const px = (pumpkin.x + 0.5) * ts;
            const py = (pumpkin.y + 0.5) * ts;
            if (px < this.camera.x - 40 || px > this.camera.x + this.canvas.width + 40 ||
                py < this.camera.y - 40 || py > this.camera.y + this.canvas.height + 40) continue;

            const runePulse = 0.7 + Math.sin(now + pumpkin.flickerPhase) * 0.2;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(pumpkin.flickerPhase);
            ctx.globalAlpha = runePulse;
            ctx.shadowBlur = 12;
            ctx.shadowColor = '#ff3b16';
            ctx.strokeStyle = '#ff6a2a';
            ctx.lineWidth = 1.5;

            ctx.beginPath();
            ctx.arc(0, 0, 13, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = '#ff3217';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const angle = -Math.PI / 2 + i * Math.PI / 4;
                const radius = i % 2 === 0 ? 7 : 3.5;
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.stroke();

            ctx.fillStyle = '#ffc15a';
            for (let i = 0; i < 4; i++) {
                ctx.save();
                ctx.rotate(i * Math.PI / 2);
                ctx.beginPath();
                ctx.moveTo(0, -16);
                ctx.lineTo(2, -12);
                ctx.lineTo(0, -9);
                ctx.lineTo(-2, -12);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
            ctx.restore();
        }

        for (const lantern of this.maze.wallLanterns) {
            const px = (lantern.x + 0.5 + lantern.wallX * 0.34) * ts;
            const py = (lantern.y + 0.5 + lantern.wallY * 0.34) * ts;
            if (px < this.camera.x - 40 || px > this.camera.x + this.canvas.width + 40 ||
                py < this.camera.y - 40 || py > this.camera.y + this.canvas.height + 40) continue;
            const flicker = 0.75 + Math.sin(now * 2 + lantern.flickerPhase) * 0.2;

            ctx.save();
            ctx.globalAlpha = flicker;

            // Torch handle and wooden shaft
            ctx.strokeStyle = '#5b3420';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px - 2, py - 6);
            ctx.lineTo(px - 2, py + 12);
            ctx.stroke();

            // Torch base / holder
            ctx.fillStyle = '#2b1a12';
            ctx.fillRect(px - 8, py - 6, 16, 4);
            ctx.strokeStyle = '#92704a';
            ctx.lineWidth = 2;
            ctx.strokeRect(px - 8, py - 6, 16, 4);

            // Flame / fire
            ctx.beginPath();
            ctx.moveTo(px, py - 12);
            ctx.lineTo(px + 6, py - 2);
            ctx.lineTo(px, py + 7);
            ctx.lineTo(px - 6, py - 2);
            ctx.closePath();
            ctx.fillStyle = '#ffb347';
            ctx.shadowBlur = 14;
            ctx.shadowColor = '#ff7f1e';
            ctx.fill();

            ctx.fillStyle = '#ffe9a0';
            ctx.beginPath();
            ctx.moveTo(px, py - 9);
            ctx.lineTo(px + 3, py - 2);
            ctx.lineTo(px, py + 3);
            ctx.lineTo(px - 3, py - 2);
            ctx.closePath();
            ctx.fill();

            ctx.restore();
        }

        // Skulls, Wall Eyes & Blood Stains
        for (const prop of this.maze.props) {
            const px = (prop.x + 0.5) * ts;
            const py = (prop.y + 0.5) * ts;
            if (px < this.camera.x - 40 || px > this.camera.x + this.canvas.width + 40 ||
                py < this.camera.y - 40 || py > this.camera.y + this.canvas.height + 40) continue;

            if (prop.type === 'skull') {
                ctx.fillStyle = '#a69989';
                ctx.beginPath();
                ctx.arc(px, py, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#100518';
                ctx.fillRect(px - 3, py - 1, 2, 2);
                ctx.fillRect(px + 1, py - 1, 2, 2);
            } else if (prop.type === 'blood_stain') {
                ctx.fillStyle = '#5c0000';
                ctx.beginPath();
                ctx.ellipse(px, py, 12, 8, Math.PI / 4, 0, Math.PI * 2);
                ctx.fill();
            } else if (prop.type === 'wall_eyes') {
                // Creepy demon eyes in wall that blink
                const blink = Math.sin(now * 1.5 + prop.blinkTimer);
                if (blink > 0) {
                    ctx.fillStyle = '#ff1100';
                    ctx.shadowBlur = 8;
                    ctx.shadowColor = '#ff0000';
                    ctx.fillRect(px - 4, py - 1, 2.5, 2.5);
                    ctx.fillRect(px + 2, py - 1, 2.5, 2.5);
                    ctx.shadowBlur = 0;
                }
            }
        }
    }

    renderTeleports(ctx) {
        if (!this.maze || !this.maze.teleports) return;
        const now = performance.now() * 0.0025;

        for (const tele of this.maze.teleports) {
            const tx = tele.worldX;
            const ty = tele.worldY;

            ctx.save();
            ctx.translate(tx, ty);

            // 1. Arcane Portal Floor Rune Base
            const outerRadius = 22;
            ctx.strokeStyle = tele.color;
            ctx.shadowBlur = 14;
            ctx.shadowColor = tele.glow;
            ctx.lineWidth = 2.2;

            // Rotating outer dashed rune circle
            ctx.save();
            ctx.rotate(now * 1.3);
            ctx.beginPath();
            ctx.setLineDash([7, 5]);
            ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // Rune spokes
            for (let i = 0; i < 4; i++) {
                const a = (i * Math.PI) / 2;
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
                ctx.lineTo(Math.cos(a) * outerRadius, Math.sin(a) * outerRadius);
                ctx.stroke();
            }
            ctx.restore();

            // 2. Swirling Inner Arcane Vortex (counter-rotating)
            ctx.save();
            ctx.rotate(-now * 2.2);

            const vortexGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
            vortexGrad.addColorStop(0, '#ffffff');
            vortexGrad.addColorStop(0.35, tele.color);
            vortexGrad.addColorStop(0.85, tele.glow);
            vortexGrad.addColorStop(1, 'rgba(0,0,0,0)');

            ctx.fillStyle = vortexGrad;
            ctx.beginPath();
            ctx.arc(0, 0, 16, 0, Math.PI * 2);
            ctx.fill();

            // Core energy swirl ellipse
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(0, 0, 11, 4.5, now * 2.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            ctx.shadowBlur = 0;
            ctx.restore();
        }
    }

    renderDroppedItems(ctx) {
        const now = performance.now() * 0.004;
        for (const item of this.droppedItems) {
            ctx.save();
            ctx.translate(item.x, item.y);
            ctx.rotate(Math.sin(now + item.x) * 0.12);
            ctx.shadowBlur = 7;
            if (item.type === 'stone') {
                ctx.fillStyle = '#9aa8ad';
                ctx.shadowColor = '#d6eff5';
                ctx.beginPath();
                ctx.moveTo(-8, 5);
                ctx.lineTo(-5, -6);
                ctx.lineTo(5, -7);
                ctx.lineTo(9, 3);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.fillStyle = '#171719';
                ctx.shadowColor = '#ff5500';
                ctx.beginPath();
                ctx.arc(0, 0, 8, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#ff5500';
                ctx.beginPath();
                ctx.moveTo(-4, -2);
                ctx.lineTo(4, 3);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    renderBombNodes(ctx) {
        const ts = this.maze.tileSize;
        const now = performance.now() * 0.004;

        for (const bomb of this.maze.bombNodes) {
            if (!bomb.active) continue;
            const cx = (bomb.x + 0.5) * ts;
            const cy = (bomb.y + 0.5) * ts + Math.sin(now + bomb.floatOffset) * 3;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.fillStyle = '#202020';
            ctx.shadowBlur = 12;
            ctx.shadowColor = '#ff3b00';
            ctx.beginPath();
            ctx.arc(0, 2, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#a16b46';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(3, -7);
            ctx.quadraticCurveTo(7, -13, 11, -10);
            ctx.stroke();
            ctx.fillStyle = '#ffcc00';
            ctx.beginPath();
            ctx.arc(11, -10, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    renderStoneNodes(ctx) {
        const ts = this.maze.tileSize;
        const now = performance.now() * 0.003;

        for (const stone of this.maze.stoneNodes) {
            if (!stone.active) continue;
            const cx = (stone.x + 0.5) * ts;
            const cy = (stone.y + 0.5) * ts + Math.sin(now + stone.floatOffset) * 3;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(Math.sin(now + stone.floatOffset) * 0.2);
            ctx.fillStyle = '#8d9ba3';
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#d0edf5';
            ctx.beginPath();
            ctx.moveTo(-9, 5);
            ctx.lineTo(-6, -7);
            ctx.lineTo(5, -9);
            ctx.lineTo(10, 1);
            ctx.lineTo(5, 9);
            ctx.lineTo(-5, 8);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
    }

    renderThrownItems(ctx) {
        for (const projectile of this.projectiles) {
            ctx.save();
            ctx.translate(projectile.x, projectile.y);
            ctx.shadowBlur = 8;
            if (projectile.type === 'bomb') {
                ctx.fillStyle = '#202020';
                ctx.shadowColor = '#ff5500';
                ctx.beginPath();
                ctx.arc(0, 0, projectile.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#a16b46';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(3, -8);
                ctx.quadraticCurveTo(7, -14, 11, -11);
                ctx.stroke();
            } else if (projectile.type === 'stone') {
                ctx.fillStyle = '#9aa8ad';
                ctx.shadowColor = '#d6eff5';
                ctx.beginPath();
                ctx.moveTo(-7, 5);
                ctx.lineTo(-4, -6);
                ctx.lineTo(6, -5);
                ctx.lineTo(8, 4);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.fillStyle = '#171719';
                ctx.shadowColor = '#ff5500';
                ctx.beginPath();
                ctx.arc(0, 0, projectile.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#ff5500';
                ctx.beginPath();
                ctx.moveTo(-4, -2);
                ctx.lineTo(4, 3);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    renderCoalNodes(ctx) {
        const ts = this.maze.tileSize;
        const now = performance.now() * 0.003;

        for (const coal of this.maze.coalNodes) {
            if (!coal.active) continue;

            const cx = (coal.x + 0.5) * ts;
            const cy = (coal.y + 0.5) * ts + Math.sin(now + coal.floatOffset) * 3;

            ctx.fillStyle = '#121214';
            ctx.shadowBlur = 9;
            ctx.shadowColor = '#ff5500';
            ctx.beginPath();
            ctx.arc(cx, cy, 10, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#ff3b00';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx - 5, cy - 3);
            ctx.lineTo(cx + 2, cy + 1);
            ctx.lineTo(cx + 6, cy - 4);
            ctx.stroke();

            ctx.shadowBlur = 0;
        }
    }

    renderPocketUpgrades(ctx) {
        const ts = this.maze.tileSize;
        const now = performance.now() * 0.004;

        for (const upgrade of this.maze.upgradeNodes) {
            if (!upgrade.active) continue;

            const x = (upgrade.x + 0.5) * ts;
            const y = (upgrade.y + 0.5) * ts + Math.sin(now) * 3;
            const pulse = 0.75 + Math.sin(now * 1.5) * 0.25;

            ctx.save();
            ctx.translate(x, y);
            ctx.shadowBlur = 16;
            ctx.shadowColor = '#8cff66';
            ctx.fillStyle = `rgba(88, 160, 62, ${pulse})`;
            ctx.beginPath();
            ctx.arc(0, 0, 13, 0, Math.PI * 2);
            ctx.fill();

            ctx.shadowBlur = 0;
            ctx.fillStyle = '#34251a';
            ctx.fillRect(-8, -7, 16, 16);
            ctx.strokeStyle = '#b7ff8b';
            ctx.lineWidth = 2;
            ctx.strokeRect(-8, -7, 16, 16);
            ctx.beginPath();
            ctx.moveTo(-5, -8);
            ctx.lineTo(-3, -12);
            ctx.lineTo(3, -12);
            ctx.lineTo(5, -8);
            ctx.stroke();

            ctx.restore();
        }
    }

    renderStaminaUpgrades(ctx) {
        const ts = this.maze.tileSize;
        const now = performance.now() * 0.004;

        for (const upgrade of this.maze.staminaUpgradeNodes) {
            if (!upgrade.active) continue;

            const x = (upgrade.x + 0.5) * ts;
            const y = (upgrade.y + 0.5) * ts + Math.sin(now) * 3;
            const pulse = 0.75 + Math.sin(now * 1.5) * 0.25;

            ctx.save();
            ctx.translate(x, y);
            ctx.shadowBlur = 18;
            ctx.shadowColor = '#62dbe8';
            ctx.fillStyle = `rgba(36, 123, 135, ${pulse})`;
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#b9faff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-7, 0);
            ctx.lineTo(-2, 0);
            ctx.lineTo(1, -7);
            ctx.lineTo(5, 5);
            ctx.lineTo(8, 0);
            ctx.stroke();
            ctx.restore();
        }
    }

    renderMapNodes(ctx) {
        const ts = this.maze.tileSize;
        const now = performance.now() * 0.004;

        for (const mapNode of this.maze.mapNodes) {
            if (!mapNode.active) continue;

            const x = (mapNode.x + 0.5) * ts;
            const y = (mapNode.y + 0.5) * ts + Math.sin(now) * 2;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(-0.15);
            ctx.shadowBlur = 14;
            ctx.shadowColor = mapNode.kind === 'compass' ? '#ff4638' : '#81dcff';
            ctx.fillStyle = '#d7c18a';
            ctx.fillRect(-10, -8, 20, 16);
            ctx.strokeStyle = '#553c26';
            ctx.lineWidth = 2;
            ctx.strokeRect(-10, -8, 20, 16);
            ctx.beginPath();
            ctx.moveTo(-5, 3);
            ctx.lineTo(-1, -3);
            ctx.lineTo(3, 2);
            ctx.lineTo(7, -4);
            ctx.stroke();
            if (mapNode.kind === 'compass') {
                ctx.fillStyle = '#e73c32';
                ctx.beginPath();
                ctx.moveTo(5, -4);
                ctx.lineTo(8, 2);
                ctx.lineTo(2, 1);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
    }

    renderMiniMap() {
        if (!this.player || !this.maze || !this.player.hasMap) return;

        const maxSize = Math.min(196, this.canvas.width * 0.32, this.canvas.height * 0.3);
        const panelWidth = maxSize + 12;
        this.drawMiniMap(
            this.ctx,
            this.maze,
            this.player,
            this.monster,
            this.currentLevel,
            this.canvas.width - panelWidth - 14,
            88,
            maxSize
        );
    }

    drawMiniMap(ctx, maze, player, monster, level, panelX, panelY, maxSize) {
        const cellSize = maxSize / Math.max(maze.cols, maze.rows);
        const mapWidth = maze.cols * cellSize;
        const mapHeight = maze.rows * cellSize;
        const panelWidth = mapWidth + 12;
        const panelHeight = mapHeight + 32;
        const mapX = panelX + 6;
        const mapY = panelY + 22;

        ctx.save();
        ctx.fillStyle = 'rgba(7, 5, 10, 0.9)';
        ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
        ctx.strokeStyle = player.hasCompass ? '#c74734' : '#80a9b5';
        ctx.lineWidth = 2;
        ctx.strokeRect(panelX, panelY, panelWidth, panelHeight);
        ctx.fillStyle = '#e9d8bd';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.t(player.hasCompass ? 'КАРТА + КОМПАС' : 'КАРТА'), panelX + 7, panelY + 11);

        for (let y = 0; y < maze.rows; y++) {
            for (let x = 0; x < maze.cols; x++) {
                const room = maze.isRoomFloor(x, y);
                const key = `${x},${y}`;
                ctx.fillStyle = maze.monsterTunnelCells.has(key)
                    ? '#d83b4f'
                    : maze.monsterTunnelWalls.has(key)
                        ? '#aab6bd'
                        : maze.isWall(x, y)
                            ? '#93858a'
                            : (room && ROOM_COLORS[room.type]) || '#24212a';
                ctx.fillRect(
                    mapX + x * cellSize,
                    mapY + y * cellSize,
                    Math.ceil(cellSize),
                    Math.ceil(cellSize)
                );
            }
        }

        const furnace = maze.furnacePos;
        const furnaceX = mapX + (furnace.x + furnace.w / 2) * cellSize;
        const furnaceY = mapY + (furnace.y + furnace.h / 2) * cellSize;
        const furnaceIconSize = Math.max(4, cellSize * 1.25);
        ctx.save();
        ctx.fillStyle = '#171016';
        ctx.strokeStyle = '#ff8b38';
        ctx.lineWidth = Math.max(1, cellSize * 0.16);
        ctx.fillRect(
            furnaceX - furnaceIconSize / 2,
            furnaceY - furnaceIconSize / 2,
            furnaceIconSize,
            furnaceIconSize
        );
        ctx.strokeRect(
            furnaceX - furnaceIconSize / 2,
            furnaceY - furnaceIconSize / 2,
            furnaceIconSize,
            furnaceIconSize
        );
        ctx.fillStyle = '#ffd45a';
        ctx.beginPath();
        ctx.moveTo(furnaceX, furnaceY + furnaceIconSize * 0.32);
        ctx.lineTo(furnaceX - furnaceIconSize * 0.28, furnaceY + furnaceIconSize * 0.08);
        ctx.lineTo(furnaceX - furnaceIconSize * 0.08, furnaceY - furnaceIconSize * 0.06);
        ctx.lineTo(furnaceX, furnaceY - furnaceIconSize * 0.34);
        ctx.lineTo(furnaceX + furnaceIconSize * 0.1, furnaceY - furnaceIconSize * 0.04);
        ctx.lineTo(furnaceX + furnaceIconSize * 0.29, furnaceY + furnaceIconSize * 0.09);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        for (const portal of maze.teleports) {
            const x = mapX + (portal.x + 0.5) * cellSize;
            const y = mapY + (portal.y + 0.5) * cellSize;
            const radius = Math.max(2, cellSize * 0.72);
            ctx.fillStyle = portal.color;
            ctx.shadowBlur = 5;
            ctx.shadowColor = portal.color;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
        }

        for (const trap of maze.spikeTraps) {
            const x = mapX + (trap.x + 0.5) * cellSize;
            const y = mapY + (trap.y + 0.5) * cellSize;
            const radius = Math.max(2, cellSize * 0.7);
            const stateColor = trap.kind === 'automatic' && trap.phase === 'arming'
                ? '#ffb347'
                : trap.raised
                    ? '#ff4a45'
                    : trap.kind === 'lever'
                        ? '#88df9b'
                        : '#aaa0aa';
            ctx.fillStyle = stateColor;
            ctx.strokeStyle = stateColor;
            ctx.lineWidth = 1;
            ctx.shadowBlur = trap.raised ? 4 : 0;
            ctx.shadowColor = stateColor;

            if (trap.raised) {
                ctx.beginPath();
                for (let i = 0; i < 8; i++) {
                    const angle = -Math.PI / 2 + i * Math.PI / 4;
                    const pointRadius = i % 2 === 0 ? radius : radius * 0.42;
                    const pointX = x + Math.cos(angle) * pointRadius;
                    const pointY = y + Math.sin(angle) * pointRadius;
                    if (i === 0) ctx.moveTo(pointX, pointY);
                    else ctx.lineTo(pointX, pointY);
                }
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.strokeRect(x - radius * 0.58, y - radius * 0.58, radius * 1.16, radius * 1.16);
                ctx.beginPath();
                ctx.moveTo(x - radius * 0.38, y);
                ctx.lineTo(x + radius * 0.38, y);
                ctx.stroke();
            }
        }

        for (const lever of maze.levers) {
            const trap = maze.spikeTraps[lever.trapId];
            if (!trap) continue;

            const x = mapX + (lever.x + 0.5) * cellSize;
            const y = mapY + (lever.y + 0.5) * cellSize;
            const radius = Math.max(2.5, cellSize * 0.8);
            const stateColor = trap.raised ? '#ff4a45' : '#88df9b';
            ctx.fillStyle = '#d5a35b';
            ctx.beginPath();
            ctx.arc(x, y, radius * 0.48, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = stateColor;
            ctx.lineWidth = 2;
            ctx.shadowBlur = 3;
            ctx.shadowColor = stateColor;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(
                x + (trap.raised ? radius * 0.25 : -radius * 0.25),
                y - (trap.raised ? radius : radius * 0.72)
            );
            ctx.stroke();
        }

        const playerMapX = mapX + player.x / maze.tileSize * cellSize;
        const playerMapY = mapY + player.y / maze.tileSize * cellSize;
        ctx.fillStyle = '#68e6ff';
        ctx.shadowBlur = 7;
        ctx.shadowColor = '#68e6ff';
        ctx.beginPath();
        ctx.arc(playerMapX, playerMapY, Math.max(2, cellSize * 0.65), 0, Math.PI * 2);
        ctx.fill();

        if (player.hasCompass && level >= 4 && monster) {
            const monsterMapX = mapX + monster.x / maze.tileSize * cellSize;
            const monsterMapY = mapY + monster.y / maze.tileSize * cellSize;
            ctx.fillStyle = '#ff3434';
            ctx.shadowColor = '#ff3434';
            ctx.beginPath();
            ctx.arc(monsterMapX, monsterMapY, Math.max(2, cellSize * 0.65), 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    // Dynamic 2D Lighting Mask
    renderLighting() {
        const lctx = this.lightCtx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        lctx.globalCompositeOperation = 'source-over';
        lctx.fillStyle = '#020004';
        lctx.fillRect(0, 0, w, h);

        lctx.globalCompositeOperation = 'destination-out';

        const screenPX = this.player.x - this.camera.x;
        const screenPY = this.player.y - this.camera.y;

        // 1. Player Lantern Light
        if (this.player.lanternActive) {
            const flicker = Math.sin(performance.now() * 0.02) * 4;

            // Keep the lantern steady when the monster approaches.
            let radius = this.player.lanternRadius + flicker;
            let beamDist = this.player.lanternBeamDist + flicker;
            if (this.player.isHiding) {
                radius *= 0.72;
                beamDist *= 0.75;
            }

            const ambGrad = lctx.createRadialGradient(screenPX, screenPY, 8, screenPX, screenPY, radius);
            ambGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
            ambGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.7)');
            ambGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

            lctx.fillStyle = ambGrad;
            lctx.beginPath();
            lctx.arc(screenPX, screenPY, radius, 0, Math.PI * 2);
            lctx.fill();

            // Forward flashlight beam
            const beamAngle = this.player.angle;
            const spread = this.player.lanternAngleSpread;

            const beamGrad = lctx.createRadialGradient(screenPX, screenPY, 15, screenPX, screenPY, beamDist);
            beamGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
            beamGrad.addColorStop(0.8, 'rgba(0, 0, 0, 0.85)');
            beamGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

            lctx.fillStyle = beamGrad;
            lctx.beginPath();
            lctx.moveTo(screenPX, screenPY);
            lctx.arc(screenPX, screenPY, beamDist, beamAngle - spread / 2, beamAngle + spread / 2);
            lctx.closePath();
            lctx.fill();
        }

        // 2. Furnace Hearth Glow
        const furnaceCenterX = (this.maze.furnacePos.x + this.maze.furnacePos.w / 2) * this.maze.tileSize - this.camera.x;
        const furnaceCenterY = (this.maze.furnacePos.y + this.maze.furnacePos.h / 2) * this.maze.tileSize - this.camera.y;
        const fPulse = Math.sin(performance.now() * 0.007) * 12;
        const furnaceRadius = 230 + fPulse;

        const fGrad = lctx.createRadialGradient(furnaceCenterX, furnaceCenterY, 30, furnaceCenterX, furnaceCenterY, furnaceRadius);
        fGrad.addColorStop(0, 'rgba(0, 0, 0, 1.0)');
        fGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.8)');
        fGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        lctx.fillStyle = fGrad;
        lctx.beginPath();
        lctx.arc(furnaceCenterX, furnaceCenterY, furnaceRadius, 0, Math.PI * 2);
        lctx.fill();

        // 3. Soft Jack-o'-lantern glow
        for (const pumpkin of this.maze.jackOLanterns) {
            const ppx = (pumpkin.x + 0.5) * this.maze.tileSize - this.camera.x;
            const ppy = (pumpkin.y + 0.5) * this.maze.tileSize - this.camera.y;
            if (ppx < -60 || ppx > w + 60 || ppy < -60 || ppy > h + 60) continue;
            const flicker = Math.sin(performance.now() * 0.01 + pumpkin.flickerPhase) * 3;
            const radius = 42 + flicker;
            const pumpkinGlow = lctx.createRadialGradient(ppx, ppy, 5, ppx, ppy, radius);
            pumpkinGlow.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
            pumpkinGlow.addColorStop(0.65, 'rgba(0, 0, 0, 0.12)');
            pumpkinGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');

            lctx.fillStyle = pumpkinGlow;
            lctx.beginPath();
            lctx.arc(ppx, ppy, radius, 0, Math.PI * 2);
            lctx.fill();
        }

        // 4. Wall torch lights
        for (const lantern of this.maze.wallLanterns) {
            const lx = (lantern.x + 0.5 + lantern.wallX * 0.34) * this.maze.tileSize - this.camera.x;
            const ly = (lantern.y + 0.5 + lantern.wallY * 0.34) * this.maze.tileSize - this.camera.y;
            if (lx < -100 || lx > w + 100 || ly < -100 || ly > h + 100) continue;
            const flicker = Math.sin(performance.now() * 0.012 + lantern.flickerPhase) * 7;
            const radius = 82 + flicker;
            const lanternGlow = lctx.createRadialGradient(lx, ly, 5, lx, ly, radius);
            lanternGlow.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
            lanternGlow.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
            lanternGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');

            lctx.fillStyle = lanternGlow;
            lctx.beginPath();
            lctx.arc(lx, ly, radius, 0, Math.PI * 2);
            lctx.fill();
        }

        // 5. Coal nodes glow
        for (const coal of this.maze.coalNodes) {
            if (!coal.active) continue;
            const cx = (coal.x + 0.5) * this.maze.tileSize - this.camera.x;
            const cy = (coal.y + 0.5) * this.maze.tileSize - this.camera.y;
            if (cx < -50 || cx > w + 50 || cy < -50 || cy > h + 50) continue;

            const cGrad = lctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
            cGrad.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
            cGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

            lctx.fillStyle = cGrad;
            lctx.beginPath();
            lctx.arc(cx, cy, 38, 0, Math.PI * 2);
            lctx.fill();
        }

        // 6. Extra pockets upgrades glow
        for (const upgrade of this.maze.upgradeNodes) {
            if (!upgrade.active) continue;
            const ux = (upgrade.x + 0.5) * this.maze.tileSize - this.camera.x;
            const uy = (upgrade.y + 0.5) * this.maze.tileSize - this.camera.y;
            if (ux < -60 || ux > w + 60 || uy < -60 || uy > h + 60) continue;
            const radius = 44 + Math.sin(performance.now() * 0.006) * 5;
            const upgradeGlow = lctx.createRadialGradient(ux, uy, 4, ux, uy, radius);
            upgradeGlow.addColorStop(0, 'rgba(0, 0, 0, 0.8)');
            upgradeGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');

            lctx.fillStyle = upgradeGlow;
            lctx.beginPath();
            lctx.arc(ux, uy, radius, 0, Math.PI * 2);
            lctx.fill();
        }

        for (const upgrade of this.maze.staminaUpgradeNodes) {
            if (!upgrade.active) continue;
            const x = (upgrade.x + 0.5) * this.maze.tileSize - this.camera.x;
            const y = (upgrade.y + 0.5) * this.maze.tileSize - this.camera.y;
            if (x < -60 || x > w + 60 || y < -60 || y > h + 60) continue;
            const radius = 46 + Math.sin(performance.now() * 0.006) * 5;
            const glow = lctx.createRadialGradient(x, y, 4, x, y, radius);
            glow.addColorStop(0, 'rgba(0, 0, 0, 0.8)');
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            lctx.fillStyle = glow;
            lctx.beginPath();
            lctx.arc(x, y, radius, 0, Math.PI * 2);
            lctx.fill();
        }

        for (const mapNode of this.maze.mapNodes) {
            if (!mapNode.active) continue;
            const mx = (mapNode.x + 0.5) * this.maze.tileSize - this.camera.x;
            const my = (mapNode.y + 0.5) * this.maze.tileSize - this.camera.y;
            if (mx < -60 || mx > w + 60 || my < -60 || my > h + 60) continue;
            const mapGlow = lctx.createRadialGradient(mx, my, 3, mx, my, 48);
            mapGlow.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
            mapGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            lctx.fillStyle = mapGlow;
            lctx.beginPath();
            lctx.arc(mx, my, 48, 0, Math.PI * 2);
            lctx.fill();
        }

        // 7. Teleport Portals Mystical Ambient Glow
        if (this.maze && this.maze.teleports) {
            const now = performance.now();
            for (const tele of this.maze.teleports) {
                const tpx = tele.worldX - this.camera.x;
                const tpy = tele.worldY - this.camera.y;

                if (tpx >= -120 && tpx <= w + 120 && tpy >= -120 && tpy <= h + 120) {
                    const tPulse = Math.sin(now * 0.005 + tele.id * 2) * 8;
                    const tr = 68 + tPulse;

                    const tGrad = lctx.createRadialGradient(tpx, tpy, 6, tpx, tpy, tr);
                    tGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
                    tGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.65)');
                    tGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

                    lctx.fillStyle = tGrad;
                    lctx.beginPath();
                    lctx.arc(tpx, tpy, tr, 0, Math.PI * 2);
                    lctx.fill();
                }
            }
        }

        this.ctx.drawImage(this.lightCanvas, 0, 0);
    }

    // Render monster glowing bleeding eyes on top of the pitch black darkness
    renderMonsterEyesGlow() {
        const mx = this.monster.x - this.camera.x + this.monster.jitterX;
        const my = this.monster.y - this.camera.y + this.monster.jitterY;

        this.ctx.save();
        this.ctx.translate(mx, my);
        this.ctx.rotate(this.monster.angle);

        this.ctx.fillStyle = this.monster.eyeColor;
        this.ctx.shadowBlur = this.monster.state === MONSTER_STATES.CHARGING ? 30 : 18;
        this.ctx.shadowColor = this.monster.eyeColor;

        const r = this.monster.radius;
        this.ctx.beginPath();
        this.ctx.ellipse(r * 0.38, -6, 5, 2.8, Math.PI / 8, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.beginPath();
        this.ctx.ellipse(r * 0.38, 6, 5, 2.8, -Math.PI / 8, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.restore();
    }

    loop(timestamp) {
        if (timestamp - this.lastRenderTime < this.frameBudgetMs) {
            requestAnimationFrame((t) => this.loop(t));
            return;
        }

        const frameInterval = timestamp - this.lastRenderTime;
        this.lastRenderTime = timestamp;
        const dt = Math.max(0, Math.min((timestamp - this.lastTime) / 1000, 0.1));
        this.lastTime = timestamp;

        this.update(dt);
        this.render();

        if (this.adaptiveFrameSamples.length < 120) {
            this.adaptiveFrameSamples.push(frameInterval);
        } else {
            const average = this.adaptiveFrameSamples.reduce((sum, value) => sum + value, 0) /
                this.adaptiveFrameSamples.length;
            if (average > 35 && this.targetFps > 30) {
                this.targetFps = 30;
                this.frameBudgetMs = 1000 / this.targetFps;
                this.renderScale = Math.max(0.55, this.renderScale - 0.08);
                this.resize();
            }
            this.adaptiveFrameSamples = [];
        }

        requestAnimationFrame((t) => this.loop(t));
    }

    start() {
        requestAnimationFrame((t) => this.loop(t));
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.game = new Game();
    window.game.start();
});
