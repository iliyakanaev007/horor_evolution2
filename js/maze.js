// Maze Generator, Collision & Pathfinding Engine

class Maze {
    constructor(cols, rows, tileSize = 48) {
        this.cols = cols;
        this.rows = rows;
        this.tileSize = tileSize;
        this.grid = []; // 0: floor, 1: wall
        this.furnacePos = { x: 0, y: 0, w: 2, h: 2 }; // grid coords
        this.rooms = []; // [{ id, rx, ry, w: 3, h: 3, cx, cy, type: 'coal'|'teleport'|'upgrade'|'stamina'|'map'|'compass' }]
        this.coalNodes = []; // {x, y, active: true, roomId} in grid coords
        this.stoneNodes = []; // {x, y, active: true, roomId} in grid coords
        this.bombNodes = []; // {x, y, active: true, roomId} in grid coords
        this.upgradeNodes = []; // {x, y, active: true, roomId} in grid coords
        this.staminaUpgradeNodes = []; // {x, y, active: true, roomId} in grid coords
        this.mapNodes = []; // {x, y, active: true, kind: 'map'|'compass', roomId}
        this.teleports = []; // [{ id, roomId, x, y, worldX, worldY, targetIndex, color, glow, name, pairId }]
        this.traps = []; // {x, y, worldX, worldY, armed, owner, claimProgress, capturedByPlayer}
        this.spikeTraps = [];
        this.levers = [];
        this.jackOLanterns = []; // {x, y, flickerPhase: float}
        this.wallLanterns = []; // {x, y, wallX, wallY, flickerPhase}
        this.props = []; // decorative {x, y, type: 'skull'|'web'}
        this.monsterTunnels = [];
        this.monsterTunnelCells = new Map();
        this.monsterTunnelWalls = new Set();
    }

    generate(coalCount = 4, upgradeCount = 1, portalCount = this.cols >= 27 ? 4 : 2, mapKind = 'map') {
        this.monsterTunnels = [];
        this.monsterTunnelCells = new Map();
        this.monsterTunnelWalls = new Set();

        // Initialize grid full of walls
        this.grid = [];
        for (let y = 0; y < this.rows; y++) {
            this.grid[y] = [];
            for (let x = 0; x < this.cols; x++) {
                this.grid[y][x] = 1;
            }
        }

        // Center room for the Furnace
        const midX = Math.floor(this.cols / 2);
        const midY = Math.floor(this.rows / 2);
        this.furnacePos = { x: midX - 1, y: midY - 1, w: 2, h: 2 };

        // Clear 3x3 room around furnace
        for (let dy = -1; dy <= 2; dy++) {
            for (let dx = -1; dx <= 2; dx++) {
                const gx = midX + dx;
                const gy = midY + dy;
                if (gx >= 0 && gx < this.cols && gy >= 0 && gy < this.rows) {
                    this.grid[gy][gx] = 0;
                }
            }
        }

        // Recursive backtracker maze carving starting around furnace room
        this.carvePassages(1, 1);

        // Ensure furnace room connects to surrounding maze
        this.grid[midY - 2][midX] = 0;
        this.grid[midY + 2][midX] = 0;
        this.grid[midY][midX - 2] = 0;
        this.grid[midY][midX + 2] = 0;

        // Braid maze (remove random walls to create loops and avoid dead-end traps)
        for (let y = 2; y < this.rows - 2; y++) {
            for (let x = 2; x < this.cols - 2; x++) {
                if (this.grid[y][x] === 1) {
                    // Check if it separates two open paths
                    const horiz = this.grid[y][x - 1] === 0 && this.grid[y][x + 1] === 0;
                    const vert = this.grid[y - 1][x] === 0 && this.grid[y + 1][x] === 0;
                    if ((horiz || vert) && Math.random() < 0.16) {
                        this.grid[y][x] = 0;
                    }
                }
            }
        }

        // Generate small rooms (coal will ONLY spawn in these rooms, and some rooms get teleports instead!)
        this.generateRoomsAndContents(coalCount, upgradeCount, portalCount, mapKind);
        this.generateMonsterTunnels();

        // Borders must remain walls
        for (let x = 0; x < this.cols; x++) {
            this.grid[0][x] = 1;
            this.grid[this.rows - 1][x] = 1;
        }
        for (let y = 0; y < this.rows; y++) {
            this.grid[y][0] = 1;
            this.grid[y][this.cols - 1] = 1;
        }

        this.generateTraps(Math.max(3, Math.floor(this.cols / 9)));
        this.generateSpikeTraps(Math.max(2, Math.floor(this.cols / 10)), Math.max(2, Math.floor(this.cols / 13)));
        this.generateFragileWalls();

        // Place Jack-o'-lanterns & Props (avoiding coal and teleport centers)
        this.spawnDecorations();
    }

    generateMonsterTunnels() {
        const featureNodes = [
            ...this.coalNodes,
            ...this.stoneNodes,
            ...this.bombNodes,
            ...this.upgradeNodes,
            ...this.staminaUpgradeNodes,
            ...this.mapNodes,
            ...this.teleports
        ];
        const isFeatureCell = (x, y) =>
            this.isRoomFloor(x, y) ||
            featureNodes.some(node => node.x === x && node.y === y);
        const isNearPlayerStart = (x, y) =>
            Math.hypot(
                x + 0.5 - (Math.floor(this.cols / 2) + 0.5),
                y + 0.5 - (Math.floor(this.rows / 2) + 2.5)
            ) < 2.5;
        const hasAlternateOpening = (x, y, excludedX, excludedY) =>
            [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => {
                const nx = x + dx;
                const ny = y + dy;
                return (nx !== excludedX || ny !== excludedY) &&
                    this.grid[ny][nx] === 0;
            });
        const candidates = [];

        for (const orientation of ['horizontal', 'vertical']) {
            const dx = orientation === 'horizontal' ? 1 : 0;
            const dy = orientation === 'vertical' ? 1 : 0;
            const sideX = orientation === 'horizontal' ? 0 : 1;
            const sideY = orientation === 'vertical' ? 0 : 1;

            for (let length = 3; length <= 5; length++) {
                const maxStartX = orientation === 'horizontal'
                    ? this.cols - length - 2
                    : this.cols - 3;
                const maxStartY = orientation === 'vertical'
                    ? this.rows - length - 2
                    : this.rows - 3;
                for (let y = 2; y <= maxStartY; y++) {
                    for (let x = 2; x <= maxStartX; x++) {
                        const cells = [];
                        let valid = true;

                        for (let i = 0; i < length; i++) {
                            const gx = x + dx * i;
                            const gy = y + dy * i;
                            const sideA = this.grid[gy - sideY][gx - sideX];
                            const sideB = this.grid[gy + sideY][gx + sideX];

                            if (this.grid[gy][gx] !== 0 ||
                                isFeatureCell(gx, gy) ||
                                isNearPlayerStart(gx, gy) ||
                                (sideA !== 1 && sideA !== 2) ||
                                (sideB !== 1 && sideB !== 2)) {
                                valid = false;
                                break;
                            }
                            cells.push({ x: gx, y: gy });
                        }
                        if (!valid) continue;

                        const entranceA = { x: x - dx, y: y - dy };
                        const entranceB = { x: x + dx * length, y: y + dy * length };
                        if (this.grid[entranceA.y][entranceA.x] !== 0 ||
                            this.grid[entranceB.y][entranceB.x] !== 0 ||
                            isFeatureCell(entranceA.x, entranceA.y) ||
                            isFeatureCell(entranceB.x, entranceB.y) ||
                            isNearPlayerStart(entranceA.x, entranceA.y) ||
                            isNearPlayerStart(entranceB.x, entranceB.y) ||
                            !hasAlternateOpening(entranceA.x, entranceA.y, x, y) ||
                            !hasAlternateOpening(
                                entranceB.x,
                                entranceB.y,
                                x + dx * (length - 1),
                                y + dy * (length - 1)
                            )) {
                            continue;
                        }

                        candidates.push({ orientation, cells, entrances: [entranceA, entranceB] });
                    }
                }
            }
        }

        for (let i = candidates.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
        }

        const applyCandidate = candidate => {
            const tunnelKeys = new Set(candidate.cells.map(cell => `${cell.x},${cell.y}`));
            const wallKeys = new Set();
            for (const cell of candidate.cells) {
                for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
                    const x = cell.x + dx;
                    const y = cell.y + dy;
                    const key = `${x},${y}`;
                    if (!tunnelKeys.has(key) && this.grid[y][x] !== 0) {
                        wallKeys.add(key);
                    }
                }
            }
            for (const key of candidate.wallCells || []) wallKeys.add(key);

            const blockedCells = new Set([...tunnelKeys, ...wallKeys]);
            const hasRemainingOpening = (entrance, tunnelNeighbor) =>
                [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => {
                    const x = entrance.x + dx;
                    const y = entrance.y + dy;
                    const key = `${x},${y}`;
                    return (x !== tunnelNeighbor.x || y !== tunnelNeighbor.y) &&
                        this.grid[y][x] === 0 &&
                        !blockedCells.has(key) &&
                        !this.isWall(x, y);
                });
            if (!hasRemainingOpening(candidate.entrances[0], candidate.cells[0]) ||
                !hasRemainingOpening(
                    candidate.entrances[1],
                    candidate.cells[candidate.cells.length - 1]
                )) {
                return false;
            }
            if (!this.playerCanReachAllFeatures(blockedCells, candidate.entrances)) return false;

            for (const cell of candidate.cells) {
                const key = `${cell.x},${cell.y}`;
                this.grid[cell.y][cell.x] = 1;
                this.monsterTunnelCells.set(key, candidate.orientation);
            }
            for (const key of wallKeys) {
                const [x, y] = key.split(',').map(Number);
                this.grid[y][x] = 1;
                this.monsterTunnelWalls.add(key);
            }
            this.monsterTunnels.push(candidate);
            return true;
        };

        for (const candidate of candidates) {
            if (applyCandidate(candidate)) return;
        }

        const fallbackCandidates = [];
        for (const orientation of ['horizontal', 'vertical']) {
            const dx = orientation === 'horizontal' ? 1 : 0;
            const dy = orientation === 'vertical' ? 1 : 0;
            const sideX = orientation === 'horizontal' ? 0 : 1;
            const sideY = orientation === 'vertical' ? 0 : 1;

            for (let length = 3; length <= 5; length++) {
                const maxStartX = orientation === 'horizontal'
                    ? this.cols - length - 2
                    : this.cols - 3;
                const maxStartY = orientation === 'vertical'
                    ? this.rows - length - 2
                    : this.rows - 3;
                for (let y = 2; y <= maxStartY; y++) {
                    for (let x = 2; x <= maxStartX; x++) {
                        const cells = [];
                        const wallCells = new Set();
                        let valid = true;

                        for (let i = 0; i < length; i++) {
                            const gx = x + dx * i;
                            const gy = y + dy * i;
                            if ((this.grid[gy][gx] !== 0 && this.grid[gy][gx] !== 1) ||
                                isFeatureCell(gx, gy) ||
                                isNearPlayerStart(gx, gy)) {
                                valid = false;
                                break;
                            }
                            cells.push({ x: gx, y: gy });

                            for (const [sideDx, sideDy] of [[sideX, sideY], [-sideX, -sideY]]) {
                                const sideCellX = gx + sideDx;
                                const sideCellY = gy + sideDy;
                                if (this.grid[sideCellY][sideCellX] !== 0) continue;
                                if (isFeatureCell(sideCellX, sideCellY) ||
                                    isNearPlayerStart(sideCellX, sideCellY) ||
                                    (sideCellX >= this.furnacePos.x &&
                                        sideCellX < this.furnacePos.x + this.furnacePos.w &&
                                        sideCellY >= this.furnacePos.y &&
                                        sideCellY < this.furnacePos.y + this.furnacePos.h)) {
                                    valid = false;
                                    break;
                                }
                                wallCells.add(`${sideCellX},${sideCellY}`);
                            }
                            if (!valid) break;
                        }
                        if (!valid) continue;

                        const entranceA = { x: x - dx, y: y - dy };
                        const entranceB = { x: x + dx * length, y: y + dy * length };
                        if (this.grid[entranceA.y][entranceA.x] !== 0 ||
                            this.grid[entranceB.y][entranceB.x] !== 0 ||
                            isFeatureCell(entranceA.x, entranceA.y) ||
                            isFeatureCell(entranceB.x, entranceB.y) ||
                            isNearPlayerStart(entranceA.x, entranceA.y) ||
                            isNearPlayerStart(entranceB.x, entranceB.y) ||
                            !hasAlternateOpening(entranceA.x, entranceA.y, x, y) ||
                            !hasAlternateOpening(
                                entranceB.x,
                                entranceB.y,
                                x + dx * (length - 1),
                                y + dy * (length - 1)
                            )) {
                            continue;
                        }

                        fallbackCandidates.push({
                            orientation,
                            cells,
                            entrances: [entranceA, entranceB],
                            wallCells: [...wallCells]
                        });
                    }
                }
            }
        }

        for (let i = fallbackCandidates.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [fallbackCandidates[i], fallbackCandidates[j]] =
                [fallbackCandidates[j], fallbackCandidates[i]];
        }
        for (const candidate of fallbackCandidates) {
            if (applyCandidate(candidate)) return;
        }
    }

    playerCanReachAllFeatures(blockedCells, requiredCells = []) {
        const start = { x: Math.floor(this.cols / 2), y: Math.floor(this.rows / 2) + 2 };
        if (blockedCells.has(`${start.x},${start.y}`) || this.isWall(start.x, start.y)) {
            return false;
        }
        const queue = [start];
        const visited = new Set([`${start.x},${start.y}`]);
        const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];

        for (let i = 0; i < queue.length; i++) {
            const current = queue[i];
            for (const [dx, dy] of directions) {
                const x = current.x + dx;
                const y = current.y + dy;
                const key = `${x},${y}`;
                if (x < 0 || x >= this.cols || y < 0 || y >= this.rows ||
                    visited.has(key) || blockedCells.has(key) || this.isWall(x, y)) {
                    continue;
                }
                visited.add(key);
                queue.push({ x, y });
            }
        }

        const featureNodes = [
            ...this.coalNodes,
            ...this.stoneNodes,
            ...this.bombNodes,
            ...this.upgradeNodes,
            ...this.staminaUpgradeNodes,
            ...this.mapNodes,
            ...this.teleports
        ];
        return [...featureNodes, ...requiredCells].every(node =>
            visited.has(`${node.x},${node.y}`)
        );
    }

    generateFragileWalls() {
        const furnaceMinX = this.furnacePos.x - 2;
        const furnaceMaxX = this.furnacePos.x + this.furnacePos.w + 1;
        const furnaceMinY = this.furnacePos.y - 2;
        const furnaceMaxY = this.furnacePos.y + this.furnacePos.h + 1;

        for (let y = 2; y < this.rows - 2; y++) {
            for (let x = 2; x < this.cols - 2; x++) {
                if (this.grid[y][x] !== 1) continue;
                const key = `${x},${y}`;
                if (this.monsterTunnelCells.has(key) || this.monsterTunnelWalls.has(key)) continue;
                if (x >= furnaceMinX && x <= furnaceMaxX &&
                    y >= furnaceMinY && y <= furnaceMaxY) continue;
                if (this.isRoomFloor(x, y)) continue;
                if (Math.random() < 0.10) {
                    this.grid[y][x] = 2;
                }
            }
        }
    }

    generateSpikeTraps(automaticCount, leverCount) {
        this.spikeTraps = [];
        this.levers = [];

        const startX = Math.floor(this.cols / 2);
        const startY = Math.floor(this.rows / 2) + 2;
        const occupied = (x, y) =>
            this.coalNodes.some(node => node.x === x && node.y === y) ||
            this.stoneNodes.some(node => node.x === x && node.y === y) ||
            this.bombNodes.some(node => node.x === x && node.y === y) ||
            this.upgradeNodes.some(node => node.x === x && node.y === y) ||
            this.staminaUpgradeNodes.some(node => node.x === x && node.y === y) ||
            this.mapNodes.some(node => node.x === x && node.y === y) ||
            this.teleports.some(node => node.x === x && node.y === y) ||
            this.traps.some(trap => trap.x === x && trap.y === y) ||
            this.spikeTraps.some(trap => trap.x === x && trap.y === y) ||
            this.levers.some(lever => lever.x === x && lever.y === y);
        const candidates = [];

        for (let y = 1; y < this.rows - 1; y++) {
            for (let x = 1; x < this.cols - 1; x++) {
                if (this.grid[y][x] !== 0 || this.isRoomFloor(x, y) || occupied(x, y)) continue;
                if (Math.hypot(x - startX, y - startY) < 5) continue;
                candidates.push({ x, y });
            }
        }

        const distantLeverCandidates = candidates
            .filter(candidate => Math.hypot(candidate.x - startX, candidate.y - startY) >= 8)
            .sort((a, b) => {
                const aDist = Math.hypot(a.x - startX, a.y - startY);
                const bDist = Math.hypot(b.x - startX, b.y - startY);
                return bDist - aDist;
            });
        const distantLever = distantLeverCandidates[0] || candidates[0];
        if (distantLever) {
            this.levers.push({
                ...distantLever,
                worldX: (distantLever.x + 0.5) * this.tileSize,
                worldY: (distantLever.y + 0.5) * this.tileSize,
                trapId: null
            });
        }

        candidates.sort(() => Math.random() - 0.5);

        const placeTrap = (kind, candidate) => {
            const id = this.spikeTraps.length;
            const startsRaised = Math.random() < 0.5;
            this.spikeTraps.push({
                id,
                ...candidate,
                worldX: (candidate.x + 0.5) * this.tileSize,
                worldY: (candidate.y + 0.5) * this.tileSize,
                kind,
                raised: startsRaised,
                phase: kind === 'automatic' && startsRaised ? 'raised' : 'hidden',
                timer: kind === 'automatic' && startsRaised ? 3 : 0,
                occupied: false
            });
            return id;
        };

        for (const candidate of candidates) {
            if (this.spikeTraps.filter(trap => trap.kind === 'automatic').length >= automaticCount) break;
            if (this.spikeTraps.every(trap =>
                Math.hypot(candidate.x - trap.x, candidate.y - trap.y) >= 3
            )) {
                placeTrap('automatic', candidate);
            }
        }

        for (const candidate of candidates) {
            if (this.spikeTraps.filter(trap => trap.kind === 'lever').length >= leverCount) break;
            if (occupied(candidate.x, candidate.y)) continue;
            if (this.spikeTraps.every(trap =>
                Math.hypot(candidate.x - trap.x, candidate.y - trap.y) >= 3
            )) {
                const lever = this.levers.find(existing => existing.trapId === null) ||
                    this.findLeverCandidate(candidates, occupied, candidate);
                if (!lever) continue;
                lever.trapId = placeTrap('lever', candidate);
            }
        }
    }

    findLeverCandidate(candidates, occupied, excludedCandidate) {
        for (const candidate of candidates) {
            if (candidate === excludedCandidate) continue;
            if (occupied(candidate.x, candidate.y)) continue;
            if (this.levers.every(lever =>
                Math.hypot(candidate.x - lever.x, candidate.y - lever.y) >= 4
            )) {
                const lever = {
                    ...candidate,
                    worldX: (candidate.x + 0.5) * this.tileSize,
                    worldY: (candidate.y + 0.5) * this.tileSize,
                    trapId: null
                };
                this.levers.push(lever);
                return lever;
            }
        }
        return null;
    }

    generateTraps(count) {
        this.traps = [];
        const furnaceCenter = {
            x: this.furnacePos.x + this.furnacePos.w / 2,
            y: this.furnacePos.y + this.furnacePos.h / 2
        };
        const candidates = [];

        for (let y = 1; y < this.rows - 1; y++) {
            for (let x = 1; x < this.cols - 1; x++) {
                if (this.grid[y][x] !== 0 || this.isRoomFloor(x, y)) continue;
                if (Math.hypot(x + 0.5 - furnaceCenter.x, y + 0.5 - furnaceCenter.y) < 5) continue;
                candidates.push({ x, y });
            }
        }

        candidates.sort(() => Math.random() - 0.5);
        for (const candidate of candidates) {
            if (this.traps.length >= count) break;
            const spacedOut = this.traps.every(trap =>
                Math.hypot(candidate.x - trap.x, candidate.y - trap.y) >= 4
            );
            if (spacedOut) {
                this.traps.push({
                    ...candidate,
                    worldX: (candidate.x + 0.5) * this.tileSize,
                    worldY: (candidate.y + 0.5) * this.tileSize,
                    armed: true,
                    owner: 'monster',
                    claimProgress: 0,
                    capturedByPlayer: false
                });
            }
        }
    }

    carvePassages(cx, cy) {
        this.grid[cy][cx] = 0;

        const dirs = [
            [0, -2], // North
            [2, 0],  // East
            [0, 2],  // South
            [-2, 0]  // West
        ].sort(() => Math.random() - 0.5);

        for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;

            if (nx > 0 && nx < this.cols - 1 && ny > 0 && ny < this.rows - 1) {
                if (this.grid[ny][nx] === 1) {
                    this.grid[cy + dy / 2][cx + dx / 2] = 0;
                    this.carvePassages(nx, ny);
                }
            }
        }
    }

    generateRoomsAndContents(coalCount, upgradeCount = 1, portalCount = this.cols >= 27 ? 4 : 2, mapKind = 'map') {
        this.rooms = [];
        this.coalNodes = [];
        this.stoneNodes = [];
        this.bombNodes = [];
        this.upgradeNodes = [];
        this.staminaUpgradeNodes = [];
        this.mapNodes = [];
        this.teleports = [];

        const stoneCount = Math.max(1, Math.floor(coalCount / 5));
        const bombCount = 1;
        const mapCount = 1;
        const staminaUpgradeCount = 1;
        const totalRoomsNeeded = coalCount + stoneCount + bombCount + upgradeCount +
            staminaUpgradeCount + mapCount + portalCount;

        const furnaceCenter = {
            x: this.furnacePos.x + this.furnacePos.w / 2,
            y: this.furnacePos.y + this.furnacePos.h / 2
        };

        // Find candidate odd coordinates (rx, ry) for 3x3 rooms
        const candidates = [];
        for (let ry = 1; ry <= this.rows - 4; ry += 2) {
            for (let rx = 1; rx <= this.cols - 4; rx += 2) {
                const cx = rx + 1;
                const cy = ry + 1;
                const distFurnace = Math.hypot(cx - furnaceCenter.x, cy - furnaceCenter.y);
                // Keep rooms at least 4.5 tiles away from the central furnace
                if (distFurnace >= 4.5) {
                    candidates.push({ rx, ry, cx, cy, distFurnace });
                }
            }
        }

        // Shuffle candidates
        candidates.sort(() => Math.random() - 0.5);

        // Select rooms ensuring they don't overlap with each other
        const chosen = [];
        for (const cand of candidates) {
            if (chosen.length >= totalRoomsNeeded) break;
            const overlap = chosen.some(r => Math.abs(cand.cx - r.cx) < 4 && Math.abs(cand.cy - r.cy) < 4);
            if (!overlap) {
                chosen.push(cand);
            }
        }

        // Relax buffer if needed
        if (chosen.length < totalRoomsNeeded) {
            for (const cand of candidates) {
                if (chosen.length >= totalRoomsNeeded) break;
                const overlap = chosen.some(r => Math.abs(cand.cx - r.cx) < 3 && Math.abs(cand.cy - r.cy) < 3);
                if (!overlap && !chosen.includes(cand)) {
                    chosen.push(cand);
                }
            }
        }

        // Carve all chosen 3x3 rooms into floor tiles
        chosen.forEach((cand, idx) => {
            for (let dy = 0; dy < 3; dy++) {
                for (let dx = 0; dx < 3; dx++) {
                    this.grid[cand.ry + dy][cand.rx + dx] = 0;
                }
            }

            this.rooms.push({
                id: idx,
                rx: cand.rx,
                ry: cand.ry,
                w: 3,
                h: 3,
                cx: cand.cx,
                cy: cand.cy,
                worldX: (cand.cx + 0.5) * this.tileSize,
                worldY: (cand.cy + 0.5) * this.tileSize,
                type: 'coal'
            });
        });

        // Shuffle rooms before distributing contents
        const shuffledRooms = [...this.rooms].sort(() => Math.random() - 0.5);
        const playerStartX = (this.furnacePos.x + 1) * this.tileSize;
        const playerStartY = (this.furnacePos.y + 3) * this.tileSize;
        const mapRoom = [...shuffledRooms].sort((a, b) =>
            Math.hypot(b.worldX - playerStartX, b.worldY - playerStartY) -
            Math.hypot(a.worldX - playerStartX, a.worldY - playerStartY)
        )[0];
        const contentRooms = shuffledRooms.filter(room => room !== mapRoom);

        // First coalCount rooms get COAL
        for (let i = 0; i < coalCount && i < contentRooms.length; i++) {
            const room = contentRooms[i];
            room.type = 'coal';
            this.coalNodes.push({
                x: room.cx,
                y: room.cy,
                active: true,
                floatOffset: Math.random() * Math.PI * 2,
                roomId: room.id
            });
        }

        // A few rooms contain throw stones. Stones share the backpack slots with coal.
        for (let i = 0; i < stoneCount && coalCount + i < contentRooms.length; i++) {
            const stoneRoom = contentRooms[coalCount + i];
            stoneRoom.type = 'stone';
            this.stoneNodes.push({
                x: stoneRoom.cx,
                y: stoneRoom.cy,
                active: true,
                floatOffset: Math.random() * Math.PI * 2,
                roomId: stoneRoom.id
            });
        }

        // Bomb rooms contain a throwable bomb.
        const bombRoom = contentRooms[coalCount + stoneCount];
        if (bombRoom) {
            bombRoom.type = 'bomb';
            this.bombNodes.push({
                x: bombRoom.cx,
                y: bombRoom.cy,
                active: true,
                floatOffset: Math.random() * Math.PI * 2,
                roomId: bombRoom.id
            });
        }

        for (let i = 0; i < upgradeCount && coalCount + stoneCount + bombCount + i < contentRooms.length; i++) {
            const upgradeRoom = contentRooms[coalCount + stoneCount + bombCount + i];
            upgradeRoom.type = 'upgrade';
            this.upgradeNodes.push({
                x: upgradeRoom.cx,
                y: upgradeRoom.cy,
                active: true,
                roomId: upgradeRoom.id
            });
        }

        const staminaUpgradeRoom = contentRooms[
            coalCount + stoneCount + bombCount + upgradeCount
        ];
        if (staminaUpgradeRoom) {
            staminaUpgradeRoom.type = 'stamina';
            this.staminaUpgradeNodes.push({
                x: staminaUpgradeRoom.cx,
                y: staminaUpgradeRoom.cy,
                active: true,
                roomId: staminaUpgradeRoom.id
            });
        }

        if (mapRoom) {
            mapRoom.type = mapKind;
            this.mapNodes.push({
                x: mapRoom.cx,
                y: mapRoom.cy,
                active: true,
                kind: mapKind,
                roomId: mapRoom.id
            });
        }

        // Remaining rooms get TELEPORTS (paired up)
        const teleportRooms = contentRooms.slice(
            coalCount + stoneCount + bombCount + upgradeCount + staminaUpgradeCount
        );
        const pairsCount = Math.floor(teleportRooms.length / 2);

        const portalStyles = [
            { color: '#b545ff', glow: '#9400d3', name: 'ФИОЛЕТОВЫЙ ПОРТАЛ' },
            { color: '#00e5ff', glow: '#0088cc', name: 'ЛАЗУРНЫЙ ПОРТАЛ' }
        ];

        for (let p = 0; p < pairsCount; p++) {
            const roomA = teleportRooms[p * 2];
            const roomB = teleportRooms[p * 2 + 1];
            if (!roomA || !roomB) break;

            roomA.type = 'teleport';
            roomB.type = 'teleport';

            const style = portalStyles[p % portalStyles.length];
            const idxA = this.teleports.length;
            const idxB = idxA + 1;

            this.teleports.push({
                id: idxA,
                roomId: roomA.id,
                x: roomA.cx,
                y: roomA.cy,
                worldX: (roomA.cx + 0.5) * this.tileSize,
                worldY: (roomA.cy + 0.5) * this.tileSize,
                targetIndex: idxB,
                color: style.color,
                glow: style.glow,
                name: style.name,
                pairId: p
            });

            this.teleports.push({
                id: idxB,
                roomId: roomB.id,
                x: roomB.cx,
                y: roomB.cy,
                worldX: (roomB.cx + 0.5) * this.tileSize,
                worldY: (roomB.cy + 0.5) * this.tileSize,
                targetIndex: idxA,
                color: style.color,
                glow: style.glow,
                name: style.name,
                pairId: p
            });
        }

        if (teleportRooms.length % 2 === 1 && this.teleports.length > 0) {
            const room = teleportRooms[teleportRooms.length - 1];
            const portalId = this.teleports.length;
            const style = portalStyles[pairsCount % portalStyles.length];
            room.type = 'teleport';
            this.teleports[0].targetIndex = portalId;
            this.teleports.push({
                id: portalId,
                roomId: room.id,
                x: room.cx,
                y: room.cy,
                worldX: (room.cx + 0.5) * this.tileSize,
                worldY: (room.cy + 0.5) * this.tileSize,
                targetIndex: 0,
                color: style.color,
                glow: style.glow,
                name: style.name,
                pairId: pairsCount
            });
        }
    }

    isRoomFloor(gx, gy) {
        for (let i = 0; i < this.rooms.length; i++) {
            const r = this.rooms[i];
            if (gx >= r.rx && gx < r.rx + r.w && gy >= r.ry && gy < r.ry + r.h) {
                return r;
            }
        }
        return null;
    }

    spawnDecorations() {
        this.jackOLanterns = [];
        this.wallLanterns = [];
        this.props = [];
        for (let y = 1; y < this.rows - 1; y++) {
            for (let x = 1; x < this.cols - 1; x++) {
                if (this.grid[y][x] === 0) {
                    // Do not spawn decorations on coal nodes or teleports
                    if (this.coalNodes.some(c => c.x === x && c.y === y)) continue;
                    if (this.stoneNodes.some(s => s.x === x && s.y === y)) continue;
                    if (this.bombNodes.some(b => b.x === x && b.y === y)) continue;
                    if (this.upgradeNodes.some(u => u.x === x && u.y === y)) continue;
                    if (this.staminaUpgradeNodes.some(u => u.x === x && u.y === y)) continue;
                    if (this.mapNodes.some(m => m.x === x && m.y === y)) continue;
                    if (this.teleports.some(t => t.x === x && t.y === y)) continue;
                    if (this.spikeTraps.some(trap => trap.x === x && trap.y === y)) continue;
                    if (this.levers.some(lever => lever.x === x && lever.y === y)) continue;

                    // Check if adjacent to a wall
                    const nearWall = (this.grid[y-1][x] === 1 || this.grid[y-1][x] === 2 ||
                                      this.grid[y+1][x] === 1 || this.grid[y+1][x] === 2 ||
                                      this.grid[y][x-1] === 1 || this.grid[y][x-1] === 2 ||
                                      this.grid[y][x+1] === 1 || this.grid[y][x+1] === 2);
                    if (nearWall) {
                        const rand = Math.random();
                        if (rand < 0.04) {
                            const tooCloseToTorch = this.wallLanterns.some(torch =>
                                Math.hypot(x - torch.x, y - torch.y) < 7
                            );
                            if (!tooCloseToTorch) {
                                const adjacentWalls = [
                                    [0, -1], [1, 0], [0, 1], [-1, 0]
                                ].filter(([dx, dy]) =>
                                    this.grid[y + dy][x + dx] === 1 ||
                                    this.grid[y + dy][x + dx] === 2
                                );
                                const [wallX, wallY] = adjacentWalls[Math.floor(Math.random() * adjacentWalls.length)];
                                this.wallLanterns.push({
                                    x,
                                    y,
                                    wallX,
                                    wallY,
                                    flickerPhase: Math.random() * 10
                                });
                            }
                        } else if (rand < 0.08) {
                            this.jackOLanterns.push({
                                x: x,
                                y: y,
                                flickerPhase: Math.random() * 10
                            });
                        } else if (rand < 0.20) {
                            const pTypes = ['skull', 'web', 'blood_stain', 'wall_eyes'];
                            this.props.push({
                                x: x,
                                y: y,
                                type: pTypes[Math.floor(Math.random() * pTypes.length)],
                                blinkTimer: Math.random() * 5
                            });
                        }
                    }
                }
            }
        }
    }

    isWall(gx, gy, entity = 'player') {
        if (gx < 0 || gx >= this.cols || gy < 0 || gy >= this.rows) return true;
        if (this.monsterTunnelCells.has(`${gx},${gy}`)) return entity !== 'monster';
        // Check if inside the solid furnace core
        if (gx >= this.furnacePos.x && gx < this.furnacePos.x + this.furnacePos.w &&
            gy >= this.furnacePos.y && gy < this.furnacePos.y + this.furnacePos.h) {
            return true;
        }
        return this.grid[gy][gx] === 1 || this.grid[gy][gx] === 2;
    }

    destroyFragileWallAt(worldX, worldY, radius = 8) {
        let destroyed = 0;
        const minGx = Math.floor((worldX - radius) / this.tileSize);
        const maxGx = Math.floor((worldX + radius) / this.tileSize);
        const minGy = Math.floor((worldY - radius) / this.tileSize);
        const maxGy = Math.floor((worldY + radius) / this.tileSize);

        for (let gy = minGy; gy <= maxGy; gy++) {
            for (let gx = minGx; gx <= maxGx; gx++) {
                if (gy < 0 || gy >= this.rows || gx < 0 || gx >= this.cols) continue;
                if (this.monsterTunnelWalls.has(`${gx},${gy}`)) continue;
                if (this.grid[gy][gx] === 2) {
                    this.grid[gy][gx] = 0;
                    destroyed++;
                }
            }
        }
        return destroyed;
    }

    destroyWallsInRadius(worldX, worldY) {
        const centerX = Math.floor(worldX / this.tileSize);
        const centerY = Math.floor(worldY / this.tileSize);
        let destroyed = 0;

        for (let gy = centerY - 1; gy <= centerY + 1; gy++) {
            for (let gx = centerX - 1; gx <= centerX + 1; gx++) {
                if (gx <= 0 || gx >= this.cols - 1 ||
                    gy <= 0 || gy >= this.rows - 1) continue;
                if (gx >= this.furnacePos.x &&
                    gx < this.furnacePos.x + this.furnacePos.w &&
                    gy >= this.furnacePos.y &&
                    gy < this.furnacePos.y + this.furnacePos.h) continue;
                if (this.monsterTunnelWalls.has(`${gx},${gy}`) ||
                    this.monsterTunnelCells.has(`${gx},${gy}`)) continue;
                if (this.grid[gy][gx] === 1 || this.grid[gy][gx] === 2) {
                    this.grid[gy][gx] = 0;
                    destroyed++;
                }
            }
        }
        return destroyed;
    }

    isWithinBlastArea(worldX, worldY, blastX, blastY) {
        const gridX = Math.floor(worldX / this.tileSize);
        const gridY = Math.floor(worldY / this.tileSize);
        const centerX = Math.floor(blastX / this.tileSize);
        const centerY = Math.floor(blastY / this.tileSize);
        return Math.abs(gridX - centerX) <= 1 && Math.abs(gridY - centerY) <= 1;
    }

    // Circle vs wall collision
    checkCollision(x, y, radius, entity = 'player', previousX = x, previousY = y) {
        const minGx = Math.floor((x - radius) / this.tileSize);
        const maxGx = Math.floor((x + radius) / this.tileSize);
        const minGy = Math.floor((y - radius) / this.tileSize);
        const maxGy = Math.floor((y + radius) / this.tileSize);

        for (let gy = minGy; gy <= maxGy; gy++) {
            for (let gx = minGx; gx <= maxGx; gx++) {
                if (this.isWall(gx, gy, entity)) {
                    // Closest point on tile to circle
                    const tileLeft = gx * this.tileSize;
                    const tileRight = tileLeft + this.tileSize;
                    const tileTop = gy * this.tileSize;
                    const tileBottom = tileTop + this.tileSize;

                    const closestX = Math.max(tileLeft, Math.min(x, tileRight));
                    const closestY = Math.max(tileTop, Math.min(y, tileBottom));

                    const distX = x - closestX;
                    const distY = y - closestY;
                    if ((distX * distX + distY * distY) < (radius * radius)) {
                        return true;
                    }
                }
            }
        }

        if (entity === 'player') {
            for (const trap of this.spikeTraps) {
                if (!trap.raised) continue;
                const tileLeft = trap.x * this.tileSize;
                const tileTop = trap.y * this.tileSize;
                const closestX = Math.max(tileLeft, Math.min(x, tileLeft + this.tileSize));
                const closestY = Math.max(tileTop, Math.min(y, tileTop + this.tileSize));
                const distX = x - closestX;
                const distY = y - closestY;
                if (distX * distX + distY * distY >= radius * radius) continue;

                const previousClosestX = Math.max(tileLeft, Math.min(previousX, tileLeft + this.tileSize));
                const previousClosestY = Math.max(tileTop, Math.min(previousY, tileTop + this.tileSize));
                const previousDistX = previousX - previousClosestX;
                const previousDistY = previousY - previousClosestY;
                const wasAlreadyBlocked = previousDistX * previousDistX + previousDistY * previousDistY < radius * radius;
                const previousDist = Math.hypot(previousX - trap.worldX, previousY - trap.worldY);
                const nextDist = Math.hypot(x - trap.worldX, y - trap.worldY);
                if (wasAlreadyBlocked && nextDist > previousDist) continue;
                return true;
            }
        }
        return false;
    }

    getSpikeSpeedMultiplier(x, y, radius) {
        return this.spikeTraps.some(trap =>
            trap.raised &&
            Math.hypot(x - trap.worldX, y - trap.worldY) <= this.tileSize * 0.75 + radius
        ) ? 0.4 : 1;
    }

    // Line of sight raycasting between world points
    hasLineOfSight(x0, y0, x1, y1, entity = 'player') {
        let gx0 = Math.floor(x0 / this.tileSize);
        let gy0 = Math.floor(y0 / this.tileSize);
        const gx1 = Math.floor(x1 / this.tileSize);
        const gy1 = Math.floor(y1 / this.tileSize);

        const dx = Math.abs(gx1 - gx0);
        const dy = Math.abs(gy1 - gy0);
        const sx = gx0 < gx1 ? 1 : -1;
        const sy = gy0 < gy1 ? 1 : -1;
        let err = dx - dy;

        while (true) {
            if (this.isWall(gx0, gy0, entity)) return false;
            if (gx0 === gx1 && gy0 === gy1) break;

            const e2 = 2 * err;
            if (e2 > -dy) {
                err -= dy;
                gx0 += sx;
            }
            if (e2 < dx) {
                err += dx;
                gy0 += sy;
            }
        }
        return true;
    }

    // BFS Pathfinding on Grid from (fromX, fromY) to (toX, toY)
    findPath(fromX, fromY, toX, toY, entity = 'player') {
        const startGx = Math.floor(fromX / this.tileSize);
        const startGy = Math.floor(fromY / this.tileSize);
        const targetGx = Math.floor(toX / this.tileSize);
        const targetGy = Math.floor(toY / this.tileSize);

        if (startGx === targetGx && startGy === targetGy) return [];
        if (this.isWall(targetGx, targetGy, entity)) return [];

        const queue = [{ x: startGx, y: startGy }];
        const visited = new Set([`${startGx},${startGy}`]);
        const parentMap = new Map();

        const dirs = [
            { x: 0, y: -1 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: -1, y: 0 }
        ];

        let found = false;
        while (queue.length > 0) {
            const curr = queue.shift();
            if (curr.x === targetGx && curr.y === targetGy) {
                found = true;
                break;
            }

            for (const d of dirs) {
                const nx = curr.x + d.x;
                const ny = curr.y + d.y;
                const key = `${nx},${ny}`;

                if (nx >= 0 && nx < this.cols && ny >= 0 && ny < this.rows && !visited.has(key)) {
                    if (!this.isWall(nx, ny, entity)) {
                        visited.add(key);
                        parentMap.set(key, curr);
                        queue.push({ x: nx, y: ny });
                    }
                }
            }
        }

        if (!found) return [];

        // Reconstruct path
        const path = [];
        let currKey = `${targetGx},${targetGy}`;
        while (currKey !== `${startGx},${startGy}`) {
            const parts = currKey.split(',').map(Number);
            path.unshift({
                x: (parts[0] + 0.5) * this.tileSize,
                y: (parts[1] + 0.5) * this.tileSize
            });
            const p = parentMap.get(currKey);
            currKey = `${p.x},${p.y}`;
        }
        return path;
    }

    // Get furthest floor point from furnace for monster spawn
    getMonsterSpawn() {
        const furnaceCenter = {
            x: this.furnacePos.x + this.furnacePos.w / 2,
            y: this.furnacePos.y + this.furnacePos.h / 2
        };

        let bestTile = { x: 1, y: 1 };
        let maxDist = -1;

        for (let y = 1; y < this.rows - 1; y++) {
            for (let x = 1; x < this.cols - 1; x++) {
                if (this.grid[y][x] === 0) {
                    const dist = Math.hypot(x - furnaceCenter.x, y - furnaceCenter.y);
                    if (dist > maxDist) {
                        maxDist = dist;
                        bestTile = { x, y };
                    }
                }
            }
        }

        return {
            x: (bestTile.x + 0.5) * this.tileSize,
            y: (bestTile.y + 0.5) * this.tileSize
        };
    }
}

window.Maze = Maze;
