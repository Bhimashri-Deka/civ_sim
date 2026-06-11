/**
 * CivGoL - Civilization Survival Simulator Engine
 * Models long-term human survival under planetary constraints using a modified Game of Life.
 */

// Cell States Constants
const STATE_EMPTY = 0;
const STATE_RURAL = 1;
const STATE_URBAN = 2;
const STATE_INFECTED = 3;
const STATE_RUINS = 4;
const STATE_SPACE_HABITAT = 5;

// State Colors Map
const COLORS = {
    [STATE_EMPTY]: '#03050c',
    [STATE_RURAL]: '#10b981',       // Emerald Green
    [STATE_URBAN]: '#3b82f6',       // Electric Blue
    [STATE_INFECTED]: '#f59e0b',    // Warning Amber
    [STATE_RUINS]: '#475569',       // Ash Grey
    [STATE_SPACE_HABITAT]: '#22d3ee' // Space Cyan
};

class CivSimulation {
    constructor() {
        // Grid Dimensions
        this.cols = 60;
        this.rows = 40;
        
        // Grids (Double buffered)
        this.earthGrid = [];
        this.spaceGrid = [];
        this.earthGridNext = [];
        this.spaceGridNext = [];
        
        // Active Tab (earth or space)
        this.activeTab = 'earth';
        
        // Simulation States
        this.isRunning = false;
        this.speedMode = 'normal'; // normal (200ms), fast (80ms), hyper (30ms)
        this.timer = null;
        
        // Metrics
        this.year = 0;
        this.earthPop = 8.0; // Billions
        this.spacePop = 0.0;  // Millions
        this.resources = 100.0; // Percent
        this.techPoints = 0.0;
        this.globalTemp = 0.0; // Anomaly in °C
        
        // Tech Levels
        this.techGreen = 0;
        this.techMedical = 0;
        this.techSpace = 0;
        this.techDiplomacy = 0;
        
        // Hazard states
        this.warTension = 0; // 0 - 100%
        this.pandemicRisk = 0; // 0 - 100%
        this.pandemicActive = false;
        this.pandemicTurnsLeft = 0;
        this.isSpaceUnlocked = false;
        
        // Historical logs
        this.history = {
            years: [0],
            population: [8.0],
            resources: [100.0],
            temperature: [0.0],
            tech: [0.0],
            spacePop: [0.0]
        };
        
        // Drawing tools
        this.currentTool = 'rural'; // rural, urban, infected, erase
        this.currentPattern = 'dot'; // dot, glider, pulsar
        this.isDrawing = false;
        
        // Stats
        this.peakPopulation = 8.0;
        this.maxSpacePop = 0.0;
        
        // HTML Bindings & UI
        this.charts = {};
    }

    init() {
        this.initGrids();
        this.setupCanvases();
        this.bindEvents();
        this.initCharts();
        this.resetSim('balanced');
        this.addLog("Epoch loaded. Adjust policies and click 'Start' to begin the 1000-year survival run.", "system-msg");
    }

    setupCanvases() {
        this.canvas = document.getElementById('sim-canvas');
        this.ctx = this.canvas.getContext('2d');
        
        // Calculate canvas dimensions dynamically based on container
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        window.addEventListener('load', () => this.resizeCanvas());
        
        // Schedule periodic resize checks as layout reflow settles
        setTimeout(() => this.resizeCanvas(), 50);
        setTimeout(() => this.resizeCanvas(), 250);
        setTimeout(() => this.resizeCanvas(), 1000);
    }

    resizeCanvas() {
        const container = this.canvas.parentElement;
        if (!container) return;
        
        let width = container.clientWidth || container.offsetWidth;
        if (!width) {
            // Try bounding client rect or fallback to a standard column size
            const rect = container.getBoundingClientRect();
            width = rect.width || 640;
        }
        
        // Keep a 3:2 aspect ratio
        const height = width * (this.rows / this.cols);
        this.canvas.width = width;
        this.canvas.height = height;
        
        this.cellWidth = width / this.cols;
        this.cellHeight = height / this.rows;
        
        this.render();
    }

    // Initialize the grids
    initGrids() {
        this.earthGrid = Array(this.rows).fill(null).map(() => Array(this.cols).fill(STATE_EMPTY));
        this.spaceGrid = Array(this.rows).fill(null).map(() => Array(this.cols).fill(STATE_EMPTY));
        this.earthGridNext = Array(this.rows).fill(null).map(() => Array(this.cols).fill(STATE_EMPTY));
        this.spaceGridNext = Array(this.rows).fill(null).map(() => Array(this.cols).fill(STATE_EMPTY));
    }

    // Load initial map based on preset
    resetSim(preset = 'balanced') {
        this.initGrids();
        
        // Stop any running loop
        if (this.isRunning) {
            this.togglePlayPause();
        }
        
        this.year = 0;
        this.resources = 100.0;
        this.techPoints = 0.0;
        this.globalTemp = 0.0;
        this.warTension = 0;
        this.pandemicRisk = 0;
        this.pandemicActive = false;
        this.pandemicTurnsLeft = 0;
        this.spacePop = 0.0;
        this.earthPop = 8.0;
        this.peakPopulation = 8.0;
        this.maxSpacePop = 0.0;
        
        // UI resetting
        this.isSpaceUnlocked = false;
        document.getElementById('tab-space').disabled = true;
        document.getElementById('tab-space').innerHTML = '<i class="fa-solid fa-rocket"></i> Space Grid <span class="lock-icon"><i class="fa-solid fa-lock"></i></span>';
        this.switchTab('earth');
        
        // Base Tech Levels
        this.techGreen = 0;
        this.techMedical = 0;
        this.techSpace = 0;
        this.techDiplomacy = 0;
        
        // Reset inputs
        const energySlider = document.getElementById('energy-policy');
        const greenSlider = document.getElementById('rd-green');
        const medSlider = document.getElementById('rd-medical');
        const spaceSlider = document.getElementById('rd-space');
        const coopSlider = document.getElementById('rd-diplomacy');
        const welfareSlider = document.getElementById('welfare-spending');
        const securitySlider = document.getElementById('security-policy');
        const presetDropdown = document.getElementById('scenario-preset');
        
        presetDropdown.value = preset;

        // Clear terminal log
        const logBox = document.getElementById('event-log');
        logBox.innerHTML = '';
        
        // Apply presets and seed grids
        switch (preset) {
            case 'balanced':
                energySlider.value = 50;
                greenSlider.value = 25;
                medSlider.value = 25;
                spaceSlider.value = 25;
                coopSlider.value = 25;
                welfareSlider.value = 30;
                securitySlider.value = 50;
                
                this.seedCluster(this.earthGrid, this.rows / 2, this.cols / 2, 8, 0.4);
                this.seedCluster(this.earthGrid, this.rows / 3, this.cols / 4, 6, 0.35);
                this.seedCluster(this.earthGrid, (this.rows * 2) / 3, (this.cols * 3) / 4, 7, 0.38);
                
                this.addLog("[EPOCH START] Scenario: Sustainable Path. Earth starts balanced.", "milestone");
                break;
                
            case 'fossil-rush':
                energySlider.value = 10; // Fossil Fuel dominant
                greenSlider.value = 10;
                medSlider.value = 20;
                spaceSlider.value = 50; // Heavy space R&D
                coopSlider.value = 20;
                welfareSlider.value = 20;
                securitySlider.value = 60;
                
                // Dense urban clusters
                this.seedCluster(this.earthGrid, this.rows / 2, this.cols / 2, 12, 0.6, STATE_URBAN);
                this.seedCluster(this.earthGrid, this.rows / 3, this.cols / 3, 8, 0.5, STATE_URBAN);
                this.seedCluster(this.earthGrid, (this.rows * 2) / 3, (this.cols * 2) / 3, 9, 0.55, STATE_URBAN);
                
                this.addLog("[EPOCH START] Scenario: Fossil Fuel Rush. Rapid urbanization. Carbon emissions and resource depletion critical.", "crisis");
                break;
                
            case 'pandemic-plague':
                energySlider.value = 60;
                greenSlider.value = 20;
                medSlider.value = 10; // Low biosecurity
                spaceSlider.value = 20;
                coopSlider.value = 50;
                welfareSlider.value = 15; // Low welfare
                securitySlider.value = 40;
                
                // Highly interconnected clusters
                this.seedCluster(this.earthGrid, this.rows / 2, this.cols / 2, 14, 0.5, STATE_URBAN);
                // Inject an initial infection center
                this.earthGrid[Math.floor(this.rows / 2)][Math.floor(this.cols / 2)] = STATE_INFECTED;
                this.pandemicActive = true;
                this.pandemicTurnsLeft = 12;
                
                this.addLog("[EPOCH START] Scenario: Pandemic Apocalypse. Biosafety warning level high. Contain outbreak before transmission cascades.", "crisis");
                break;
                
            case 'techno-utopia':
                energySlider.value = 80; // High renewable
                greenSlider.value = 30;
                medSlider.value = 20;
                spaceSlider.value = 40;
                coopSlider.value = 10;
                welfareSlider.value = 40;
                securitySlider.value = 50;
                
                this.techPoints = 350; // High starting tech
                this.techGreen = 80;
                this.techMedical = 60;
                this.techSpace = 120; // Unlocked!
                this.techDiplomacy = 50;
                
                // Clean rural cities
                this.seedCluster(this.earthGrid, this.rows / 2, this.cols / 2, 8, 0.35);
                this.seedCluster(this.earthGrid, this.rows / 4, this.cols / 2, 5, 0.3);
                
                this.addLog("[EPOCH START] Scenario: Techno-Utopia. Space travel initialized. Initial resource levels optimized.", "milestone");
                break;
                
            case 'resource-starving':
                energySlider.value = 40;
                greenSlider.value = 15;
                medSlider.value = 15;
                spaceSlider.value = 20;
                coopSlider.value = 50;
                welfareSlider.value = 30;
                securitySlider.value = 80; // High military defense
                
                this.resources = 35.0; // Starvation
                this.warTension = 60; // Hot tension
                
                this.seedCluster(this.earthGrid, this.rows / 2, this.cols / 2, 10, 0.45);
                this.seedCluster(this.earthGrid, this.rows / 3, this.cols / 4, 6, 0.4);
                
                this.addLog("[EPOCH START] Scenario: Resource Scarcity. Severe mineral/energy depletion. War tension high.", "crisis");
                break;
        }
        
        // Normalize sliders values
        this.updateSlidersFromUI();
        this.recalculatePopulations();
        this.updateStatsUI();
        
        // Clear and reset charts history
        this.history = {
            years: [0],
            population: [this.earthPop],
            resources: [this.resources],
            temperature: [this.globalTemp],
            tech: [this.techPoints],
            spacePop: [0.0]
        };
        
        this.updateCharts();
        this.render();
    }

    // Seed localized circular clusters of cells
    seedCluster(grid, centerY, centerX, radius, density, defaultState = STATE_RURAL) {
        centerY = Math.floor(centerY);
        centerX = Math.floor(centerX);
        
        for (let y = centerY - radius; y <= centerY + radius; y++) {
            for (let x = centerX - radius; x <= centerX + radius; x++) {
                if (y < 0 || y >= this.rows || x < 0 || x >= this.cols) continue;
                
                // Distance formula to restrict seed shape to circular bubble
                const dist = Math.sqrt(Math.pow(y - centerY, 2) + Math.pow(x - centerX, 2));
                if (dist <= radius && Math.random() < density) {
                    grid[y][x] = defaultState;
                }
            }
        }
    }

    // Gather policy sliders and balance them
    updateSlidersFromUI() {
        const rdSliders = Array.from(document.querySelectorAll('.rd-slider'));
        const totalAlloc = rdSliders.reduce((sum, s) => sum + parseInt(s.value), 0);
        
        // Prevent division by zero
        const divisor = totalAlloc === 0 ? 1 : totalAlloc;
        
        // Normalize Tech Allocations to sum to 100%
        rdSliders.forEach(slider => {
            const val = parseInt(slider.value);
            const normalizedPercent = Math.round((val / divisor) * 100);
            
            const badge = document.getElementById(`${slider.id}-val`);
            if (badge) badge.innerText = `${normalizedPercent}%`;
            
            // Set internally
            if (slider.id === 'rd-green') this.allocGreen = normalizedPercent / 100;
            if (slider.id === 'rd-medical') this.allocMedical = normalizedPercent / 100;
            if (slider.id === 'rd-space') this.allocSpace = normalizedPercent / 100;
            if (slider.id === 'rd-diplomacy') this.allocDiplomacy = normalizedPercent / 100;
        });

        // Parse energy and details
        const energySlider = document.getElementById('energy-policy');
        const energyVal = parseInt(energySlider.value);
        const energyBadge = document.getElementById('energy-policy-val');
        
        this.energyRenewableRatio = energyVal / 100; // 0 (100% fossil) -> 1 (100% green)
        
        if (energyBadge) {
            if (energyVal >= 75) {
                energyBadge.className = "val-badge green";
                energyBadge.innerText = `Renewables (${energyVal}%)`;
            } else if (energyVal >= 35) {
                energyBadge.className = "val-badge blue";
                energyBadge.innerText = `Transition (${energyVal}%)`;
            } else {
                energyBadge.className = "val-badge red";
                energyBadge.innerText = `Fossil Fuels (${energyVal}%)`;
            }
        }
        
        // Welfare Slider
        const welfareSlider = document.getElementById('welfare-spending');
        this.welfareSpending = parseInt(welfareSlider.value);
        const welfareBadge = document.getElementById('welfare-spending-val');
        if (welfareBadge) {
            welfareBadge.innerText = `${this.welfareSpending}%`;
            if (this.welfareSpending >= 50) {
                welfareBadge.className = "val-badge green";
            } else if (this.welfareSpending >= 25) {
                welfareBadge.className = "val-badge blue";
            } else {
                welfareBadge.className = "val-badge red";
            }
        }

        // Security Slider
        const securitySlider = document.getElementById('security-policy');
        const securityVal = parseInt(securitySlider.value);
        const securityBadge = document.getElementById('security-policy-val');
        
        this.securityCoopRatio = securityVal / 100; // 0 (Military) -> 1 (Diplomacy)
        if (securityBadge) {
            if (securityVal >= 70) {
                securityBadge.innerText = "Diplomacy Focus";
                securityBadge.className = "val-badge green";
            } else if (securityVal >= 35) {
                securityBadge.innerText = "Balanced";
                securityBadge.className = "val-badge blue";
            } else {
                securityBadge.innerText = "Military Focus";
                securityBadge.className = "val-badge red";
            }
        }
    }

    bindEvents() {
        // Play/Pause button
        document.getElementById('btn-play-pause').addEventListener('click', () => this.togglePlayPause());
        
        // Step button
        document.getElementById('btn-step').addEventListener('click', () => {
            if (!this.isRunning) this.tick();
        });
        
        // Speed button cycles between normal -> fast -> hyper
        document.getElementById('btn-speed').addEventListener('click', () => this.toggleSpeed());
        
        // Reset button
        document.getElementById('btn-reset').addEventListener('click', () => {
            const preset = document.getElementById('scenario-preset').value;
            this.resetSim(preset);
        });

        // Scenario Preset Selector change
        document.getElementById('scenario-preset').addEventListener('change', (e) => {
            this.resetSim(e.target.value);
        });

        // Dynamic sliders updates
        const sliders = document.querySelectorAll('.custom-slider');
        sliders.forEach(slider => {
            slider.addEventListener('input', () => this.updateSlidersFromUI());
        });

        // Tab selection Earth/Space
        document.getElementById('tab-earth').addEventListener('click', () => this.switchTab('earth'));
        document.getElementById('tab-space').addEventListener('click', () => this.switchTab('space'));

        // Brush tools binding
        const toolBtns = document.querySelectorAll('.tool-btn');
        toolBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.currentTarget;
                if (target.id.startsWith('tool-')) {
                    document.querySelectorAll('[id^="tool-"]').forEach(b => b.classList.remove('active'));
                    target.classList.add('active');
                    this.currentTool = target.id.replace('tool-', '');
                } else if (target.id.startsWith('pat-')) {
                    document.querySelectorAll('[id^="pat-"]').forEach(b => b.classList.remove('active'));
                    target.classList.add('active');
                    this.currentPattern = target.id.replace('pat-', '');
                }
            });
        });

        document.getElementById('pat-clear').addEventListener('click', () => this.clearActiveGrid());

        // Disasters Center bindings
        document.getElementById('disaster-war').addEventListener('click', () => this.triggerNuclearWar());
        document.getElementById('disaster-plague').addEventListener('click', () => this.triggerEpidemic(true));
        document.getElementById('disaster-asteroid').addEventListener('click', () => this.triggerAsteroidImpact());
        document.getElementById('disaster-solar').addEventListener('click', () => this.triggerSolarFlare());

        // Modal restart btn
        document.getElementById('overlay-restart-btn').addEventListener('click', () => {
            document.getElementById('game-overlay').classList.add('hidden');
            const preset = document.getElementById('scenario-preset').value;
            this.resetSim(preset);
        });

        // Drawing events on Canvas
        this.canvas.addEventListener('mousedown', (e) => {
            this.isDrawing = true;
            this.handleDraw(e);
        });
        
        this.canvas.addEventListener('mousemove', (e) => {
            if (this.isDrawing) this.handleDraw(e);
        });
        
        window.addEventListener('mouseup', () => {
            this.isDrawing = false;
        });
    }

    // Handles drawing clicks on canvas
    handleDraw(event) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        
        const clickX = (event.clientX - rect.left) * scaleX;
        const clickY = (event.clientY - rect.top) * scaleY;
        
        const col = Math.floor(clickX / this.cellWidth);
        const row = Math.floor(clickY / this.cellHeight);
        
        if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
        
        const grid = this.activeTab === 'earth' ? this.earthGrid : this.spaceGrid;
        
        // Define target cell state based on tool selection
        let drawState = STATE_EMPTY;
        if (this.currentTool === 'rural') drawState = STATE_RURAL;
        else if (this.currentTool === 'urban') drawState = STATE_URBAN;
        else if (this.currentTool === 'infected') drawState = STATE_INFECTED;
        
        if (this.currentPattern === 'dot') {
            grid[row][col] = drawState;
        } 
        else if (this.currentPattern === 'glider') {
            // Draws standard Game of Life glider pointing south-east
            const coords = [[0,1], [1,2], [2,0], [2,1], [2,2]];
            coords.forEach(([dy, dx]) => {
                const ny = (row + dy) % this.rows;
                const nx = (col + dx) % this.cols;
                grid[ny][nx] = drawState;
            });
        } 
        else if (this.currentPattern === 'pulsar') {
            // Draw a neat 3x3 simple cross pattern representing a dense core
            const coords = [
                [-1, 0], [0, -1], [0, 0], [0, 1], [1, 0],
                [-1,-1], [-1,1], [1,-1], [1,1]
            ];
            coords.forEach(([dy, dx]) => {
                const ny = (row + dy + this.rows) % this.rows;
                const nx = (col + dx + this.cols) % this.cols;
                grid[ny][nx] = drawState;
            });
        }
        
        this.recalculatePopulations();
        this.updateStatsUI();
        this.render();
    }

    clearActiveGrid() {
        const grid = this.activeTab === 'earth' ? this.earthGrid : this.spaceGrid;
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                grid[y][x] = STATE_EMPTY;
            }
        }
        this.addLog(`Cleared the ${this.activeTab} grid.`, "system-msg");
        this.recalculatePopulations();
        this.updateStatsUI();
        this.render();
    }

    switchTab(tab) {
        if (tab === 'space' && !this.isSpaceUnlocked) return;
        
        this.activeTab = tab;
        document.getElementById('tab-earth').classList.toggle('active', tab === 'earth');
        document.getElementById('tab-space').classList.toggle('active', tab === 'space');
        
        // Toggle drawing brush colors to accommodate space mode
        const ruralBtn = document.getElementById('tool-rural');
        if (tab === 'space') {
            ruralBtn.innerHTML = '<i class="fa-solid fa-satellite"></i> Habitat';
        } else {
            ruralBtn.innerHTML = '<i class="fa-solid fa-wheat-awn"></i> Rural';
        }
        
        this.render();
    }

    togglePlayPause() {
        this.isRunning = !this.isRunning;
        const btn = document.getElementById('btn-play-pause');
        
        if (this.isRunning) {
            btn.innerHTML = '<i class="fa-solid fa-pause"></i> <span class="btn-text">Pause</span>';
            btn.className = "btn btn-secondary";
            
            let interval = 250;
            if (this.speedMode === 'fast') interval = 90;
            if (this.speedMode === 'hyper') interval = 30;
            
            this.timer = setInterval(() => this.tick(), interval);
        } else {
            btn.innerHTML = '<i class="fa-solid fa-play"></i> <span class="btn-text">Start</span>';
            btn.className = "btn btn-primary";
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    toggleSpeed() {
        if (this.speedMode === 'normal') {
            this.speedMode = 'fast';
            document.getElementById('speed-label').innerText = 'Fast';
        } else if (this.speedMode === 'fast') {
            this.speedMode = 'hyper';
            document.getElementById('speed-label').innerText = 'Hyper';
        } else {
            this.speedMode = 'normal';
            document.getElementById('speed-label').innerText = 'Normal';
        }
        
        // Restart timer with new interval if currently running
        if (this.isRunning) {
            this.togglePlayPause();
            this.togglePlayPause();
        }
    }

    addLog(message, className = '') {
        const log = document.getElementById('event-log');
        const line = document.createElement('div');
        line.className = `log-line ${className}`;
        line.innerText = `[Y-${this.year.toString().padStart(3, '0')}] ${message}`;
        log.appendChild(line);
        log.scrollTop = log.scrollHeight;
    }

    // Mathematical counts of cells on grids
    recalculatePopulations() {
        let rural = 0;
        let urban = 0;
        let infected = 0;
        let spaceColonies = 0;
        
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                if (this.earthGrid[y][x] === STATE_RURAL) rural++;
                else if (this.earthGrid[y][x] === STATE_URBAN) urban++;
                else if (this.earthGrid[y][x] === STATE_INFECTED) infected++;
                
                if (this.spaceGrid[y][x] === STATE_SPACE_HABITAT) spaceColonies++;
            }
        }
        
        // Multipliers: Rural cells = 100M population, Urban/Infected = 400M
        this.earthPop = (rural * 0.1) + ((urban + infected) * 0.4);
        
        // Space habitats represent 100M population off-world
        this.spacePop = spaceColonies * 150.0; // Millions
        
        if (this.earthPop + (this.spacePop / 1000) > this.peakPopulation) {
            this.peakPopulation = parseFloat((this.earthPop + (this.spacePop / 1000)).toFixed(2));
        }
        if (this.spacePop > this.maxSpacePop) {
            this.maxSpacePop = this.spacePop;
        }
    }

    // Updates numbers, survival score, and risk bars in DOM
    updateStatsUI() {
        document.getElementById('stat-earth-pop').innerText = `${this.earthPop.toFixed(2)} B`;
        document.getElementById('stat-resources').innerText = `${this.resources.toFixed(1)}%`;
        document.getElementById('stat-tech').innerText = `${this.techPoints.toFixed(0)}`;
        document.getElementById('stat-space-pop').innerText = `${(this.spacePop).toFixed(0)} M`;
        document.getElementById('sim-year').innerText = `Year ${this.year} / 1000`;
        
        // Display Delta descriptions
        const resourcesDeltaEl = document.getElementById('stat-resources-delta');
        const activeCells = this.countTotalActiveCells();
        const drainCoeff = (this.energyRenewableRatio * 0.15) + ((1 - this.energyRenewableRatio) * 1.8);
        const resourceDecrease = activeCells * 0.002 * drainCoeff;
        
        if (this.resources <= 0) {
            resourcesDeltaEl.innerText = "DEPLETED (Severe Penalties)";
            resourcesDeltaEl.className = "stat-delta text-red";
        } else {
            resourcesDeltaEl.innerText = `-${resourceDecrease.toFixed(2)}%/yr (drain rate)`;
            resourcesDeltaEl.className = "stat-delta text-blue";
        }
        
        // Space Colony Status UI text
        const spaceStatusEl = document.getElementById('space-status-txt');
        if (!this.isSpaceUnlocked) {
            spaceStatusEl.innerText = "Space travel locked (Tech 100)";
            spaceStatusEl.className = "stat-delta text-grey";
        } else {
            const spaceships = Math.max(0, Math.floor(this.techSpace / 10));
            spaceStatusEl.innerText = `Active colonies (Launch probability: ${Math.min(100, Math.floor(this.allocSpace * 80))}%/yr)`;
            spaceStatusEl.className = "stat-delta text-cyan";
        }

        // Tech Generation Rate
        const techSpeedEl = document.getElementById('tech-speed');
        const ruralCount = this.countCells(this.earthGrid, STATE_RURAL);
        const urbanCount = this.countCells(this.earthGrid, STATE_URBAN);
        const techGrowthRate = ((ruralCount * 0.1) + (urbanCount * 0.8)) * ((1 - this.energyRenewableRatio) * 1.5 + 1.0) * (1 - (this.welfareSpending / 120));
        techSpeedEl.innerText = `+${techGrowthRate.toFixed(1)} Tech/yr (R&D focused)`;

        // Calculate and Update Gauges
        document.getElementById('temp-indicator').innerText = `+${this.globalTemp.toFixed(2)} °C`;
        const climateBar = document.getElementById('climate-progress');
        // Critical point is 4.0 °C
        const climatePct = Math.min(100, (this.globalTemp / 4.0) * 100);
        climateBar.style.width = `${climatePct}%`;
        climateBar.className = `progress-bar ${this.globalTemp > 3.0 ? 'red' : (this.globalTemp > 1.5 ? 'yellow' : 'green')}`;
        
        // Pandemic Risk Gauge
        document.getElementById('pandemic-indicator').innerText = `${this.pandemicRisk.toFixed(0)}%`;
        const pandemicBar = document.getElementById('pandemic-progress');
        pandemicBar.style.width = `${this.pandemicRisk}%`;
        pandemicBar.className = `progress-bar ${this.pandemicActive ? 'red' : (this.pandemicRisk > 50 ? 'yellow' : 'blue')}`;

        // War Tension Gauge
        document.getElementById('war-indicator').innerText = `${this.warTension.toFixed(0)}%`;
        const warBar = document.getElementById('war-progress');
        warBar.style.width = `${this.warTension}%`;
        warBar.className = `progress-bar ${this.warTension > 75 ? 'red' : (this.warTension > 40 ? 'yellow' : 'blue')}`;

        // Survival Score calculations
        const score = this.calculateSurvivalRating();
        const scoreEl = document.getElementById('stat-survival');
        scoreEl.innerText = `${score}%`;
        scoreEl.className = `stat-val font-mono ${score > 70 ? 'text-green' : (score > 40 ? 'text-yellow' : 'text-red')}`;
    }

    calculateSurvivalRating() {
        if (this.earthPop <= 0 && this.spacePop <= 0) return 0;
        
        // Factors impacting human survival
        let tempPenalty = Math.max(0, (this.globalTemp - 1.2) * 20); // Big penalty above 1.2°C
        let resourcePenalty = (100 - this.resources) * 0.4;
        let tensionPenalty = this.warTension * 0.35;
        let pandemicPenalty = this.pandemicActive ? 30 : this.pandemicRisk * 0.2;
        
        // Colonization acts as a massive hedge
        let spaceColoniesBonus = Math.min(45, (this.spacePop / 200) * 12);
        
        let rating = 100 - tempPenalty - resourcePenalty - tensionPenalty - pandemicPenalty + spaceColoniesBonus;
        return Math.max(1, Math.min(99, Math.round(rating)));
    }

    countTotalActiveCells() {
        let count = 0;
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                const s = this.earthGrid[y][x];
                if (s === STATE_RURAL || s === STATE_URBAN || s === STATE_INFECTED) count++;
            }
        }
        return count;
    }

    countCells(grid, state) {
        let count = 0;
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                if (grid[y][x] === state) count++;
            }
        }
        return count;
    }

    // Core Tick Function - Iterates one simulated year
    tick() {
        this.year++;
        
        // Check Loss condition (zero global population)
        if (this.earthPop <= 0 && this.spacePop <= 0) {
            this.endSimulation(false, "Human civilization has collapsed into extinction. Population has reached zero on Earth and all off-world colonies.");
            return;
        }
        
        // Check Win condition (1,000 years survived)
        if (this.year >= 1000) {
            this.endSimulation(true, "Congratulations! Under your policy guidance, humanity has successfully survived for 1,000 years, establishing durable off-world structures.");
            return;
        }
        
        // Update variables from UI inputs
        this.updateSlidersFromUI();
        
        // 1. Tech & Scientific Progress
        const ruralCount = this.countCells(this.earthGrid, STATE_RURAL);
        const urbanCount = this.countCells(this.earthGrid, STATE_URBAN);
        const activeCells = ruralCount + urbanCount;
        
        // Urban cells contribute 8x tech compared to rural. Fossil fuel fuels acceleration but welfare spending draws from tech.
        const techYield = ((ruralCount * 0.1) + (urbanCount * 0.8)) * ((1 - this.energyRenewableRatio) * 1.5 + 1.0) * (1 - (this.welfareSpending / 120));
        this.techPoints += Math.max(0, techYield);
        
        // Allocate points based on normalized sliders
        this.techGreen += techYield * this.allocGreen;
        this.techMedical += techYield * this.allocMedical;
        this.techSpace += techYield * this.allocSpace;
        this.techDiplomacy += techYield * this.allocDiplomacy;
        
        // Space Tech Unlock Check
        if (!this.isSpaceUnlocked && this.techSpace >= 100) {
            this.isSpaceUnlocked = true;
            document.getElementById('tab-space').disabled = false;
            document.getElementById('tab-space').innerHTML = '<i class="fa-solid fa-rocket"></i> Space Grid';
            this.addLog("[TECH UNLOCKED] Space Colonization active! Launch engines ready.", "tech-unlock");
        }
        
        // 2. Resource Consumption
        // Resources drain based on active cells, scaled by energy policies & Green tech efficiencies
        const drainCoeff = (this.energyRenewableRatio * 0.15) + ((1 - this.energyRenewableRatio) * 1.8);
        const greenEfficiency = Math.max(0.3, 1 - (this.techGreen * 0.002));
        const resourcesDrained = activeCells * 0.002 * drainCoeff * greenEfficiency;
        
        this.resources = Math.max(0, this.resources - resourcesDrained);
        
        // 3. Climate Change & Global Temperature
        // Carbon emissions based on energy policies and tech
        if (this.resources > 0) {
            const baseEmission = urbanCount * 0.0006 + ruralCount * 0.0001;
            const emissionsModifier = (1 - this.energyRenewableRatio) * Math.max(0.1, 1 - (this.techGreen * 0.0035));
            const emissions = baseEmission * emissionsModifier;
            this.globalTemp += emissions;
        } else {
            // Emits less if collapsed
            this.globalTemp = Math.max(0, this.globalTemp - 0.005);
        }
        
        // Decadal Milestones & warnings
        if (this.year % 50 === 0) {
            if (this.globalTemp > 2.5) {
                this.addLog(`Climate crisis heating planet: +${this.globalTemp.toFixed(1)}°C. Desertification spreading.`, "crisis");
            }
            if (this.resources < 20) {
                this.addLog("Strategic reserves nearing critical threshold! Economic panic imminent.", "crisis");
            }
        }
        
        // 4. Hazards & Disasters Check
        this.updateRisks();
        
        // Random disaster occurrences
        this.checkRandomEvents();
        
        // 5. CA Cellular Automata Step
        this.evolveGrids();
        
        // Recalculate and sync with DOM
        this.recalculatePopulations();
        this.updateStatsUI();
        
        // Record History & Chart Update
        if (this.year % 5 === 0) {
            this.history.years.push(this.year);
            this.history.population.push(parseFloat(this.earthPop.toFixed(2)));
            this.history.resources.push(parseFloat(this.resources.toFixed(1)));
            this.history.temperature.push(parseFloat(this.globalTemp.toFixed(2)));
            this.history.tech.push(parseFloat(this.techPoints.toFixed(0)));
            this.history.spacePop.push(parseFloat((this.spacePop / 1000).toFixed(3))); // Scale space to billions
            
            // Limit charts performance footprint
            if (this.history.years.length > 200) {
                this.history.years.shift();
                this.history.population.shift();
                this.history.resources.shift();
                this.history.temperature.shift();
                this.history.tech.shift();
                this.history.spacePop.shift();
            }
            
            this.updateCharts();
        }
        
        this.render();
    }

    // Dynamic hazard thresholds
    updateRisks() {
        // A: Pandemic Risk: scales with urban density and overall population, reduced by medical tech
        const densityMultiplier = this.countCells(this.earthGrid, STATE_URBAN) * 0.4;
        const diseaseSecurity = (this.techMedical * 0.5) + (this.welfareSpending * 0.6);
        this.pandemicRisk = Math.max(2, Math.min(95, densityMultiplier - diseaseSecurity));
        
        // Pandemic recovery updates
        if (this.pandemicActive) {
            this.pandemicTurnsLeft--;
            if (this.pandemicTurnsLeft <= 0) {
                this.pandemicActive = false;
                this.addLog("Pandemic outbreak is finally under control.", "milestone");
            }
        }

        // B: War Tension: scales with population density, resource depletion, and military posture
        const resourceScarcityFactor = Math.max(0, 100 - this.resources) * 0.8;
        const overcrowding = this.earthPop * 4.0;
        const diplomacyFactor = (this.techDiplomacy * 0.6) + (this.securityCoopRatio * 45) + (this.welfareSpending * 0.3);
        const defensivePosture = (1 - this.securityCoopRatio) * 20; // high military raises tension
        
        this.warTension = Math.max(0, Math.min(100, (resourceScarcityFactor + overcrowding + defensivePosture) - diplomacyFactor));
        
        // C: War trigger
        if (this.warTension >= 100) {
            this.triggerNuclearWar();
        }
    }

    checkRandomEvents() {
        // Check for Pandemic outbreak
        if (!this.pandemicActive && Math.random() * 100 < (this.pandemicRisk * 0.025)) {
            this.triggerEpidemic(false);
        }
        
        // Climate extreme disaster events: (Wildfires, crop failure, heat waves)
        if (this.globalTemp > 1.8 && Math.random() < (this.globalTemp - 1.5) * 0.05) {
            this.triggerClimateCatastrophe();
        }
    }

    triggerClimateCatastrophe() {
        const severity = Math.min(8, Math.floor((this.globalTemp - 1.5) * 2) + 2);
        let destroyed = 0;
        
        // Turn random cells into ruins
        for (let i = 0; i < severity * 3; i++) {
            const rx = Math.floor(Math.random() * this.cols);
            const ry = Math.floor(Math.random() * this.rows);
            
            if (this.earthGrid[ry][rx] === STATE_RURAL || this.earthGrid[ry][rx] === STATE_URBAN) {
                this.earthGrid[ry][rx] = STATE_RUINS;
                destroyed++;
            }
        }
        
        if (destroyed > 0) {
            this.addLog(`Climate disaster: Extreme storms/heatwaves devastated ${destroyed} regions.`, "crisis");
        }
    }

    triggerEpidemic(manual = false) {
        this.pandemicActive = true;
        // Pandemic duration decreases with Medical tech
        this.pandemicTurnsLeft = Math.max(4, Math.floor(12 - (this.techMedical * 0.04)));
        
        // Infect a few random starting cells
        let infectedCount = 0;
        for (let attempt = 0; attempt < 15; attempt++) {
            const rx = Math.floor(Math.random() * this.cols);
            const ry = Math.floor(Math.random() * this.rows);
            if (this.earthGrid[ry][rx] === STATE_RURAL || this.earthGrid[ry][rx] === STATE_URBAN) {
                this.earthGrid[ry][rx] = STATE_INFECTED;
                infectedCount++;
            }
        }
        
        if (infectedCount > 0) {
            this.addLog(`ALERT: Global Pandemic initiated! Pathogen vector spreading through hubs.`, "crisis");
        } else if (manual) {
            this.addLog("No active hosts found on grid to infect.", "system-msg");
        }
    }

    triggerNuclearWar() {
        this.addLog("ALERT: War tension reached critical capacity! Strategic strikes launched.", "crisis");
        
        // Bomb 1 to 3 targets depending on population/tension
        const centers = Math.floor(Math.random() * 2) + 1;
        let casualties = 0;
        
        for (let c = 0; c < centers; c++) {
            const targetY = Math.floor(Math.random() * this.rows);
            const targetX = Math.floor(Math.random() * this.cols);
            
            // Blast radius depends on military tech (simulated)
            const blastRadius = Math.floor(Math.random() * 3) + 3; // radius of 3-5
            
            for (let y = targetY - blastRadius; y <= targetY + blastRadius; y++) {
                for (let x = targetX - blastRadius; x <= targetX + blastRadius; x++) {
                    // wrapping coordinates
                    const wrapY = (y + this.rows) % this.rows;
                    const wrapX = (x + this.cols) % this.cols;
                    
                    const dist = Math.sqrt(Math.pow(y - targetY, 2) + Math.pow(x - targetX, 2));
                    if (dist <= blastRadius) {
                        const cell = this.earthGrid[wrapY][wrapX];
                        if (cell === STATE_RURAL || cell === STATE_URBAN || cell === STATE_INFECTED) {
                            casualties++;
                        }
                        this.earthGrid[wrapY][wrapX] = STATE_RUINS;
                    }
                }
            }
        }
        
        this.warTension = 15; // Reset tension after war releases pressure
        this.addLog(`WAR RESULTS: Nuclear fire decimated ${casualties} sectors. Global population decimated.`, "crisis");
        this.recalculatePopulations();
        this.updateStatsUI();
        this.render();
    }

    triggerAsteroidImpact() {
        this.addLog("CRITICAL COLLISION: Astronomical observatories report massive impactor breach!", "crisis");
        
        // Bomb a giant chunk in the center
        const centerY = Math.floor(this.rows / 2) + Math.floor(Math.random() * 6 - 3);
        const centerX = Math.floor(this.cols / 2) + Math.floor(Math.random() * 8 - 4);
        const impactRadius = 8;
        
        let impactCount = 0;
        for (let y = centerY - impactRadius; y <= centerY + impactRadius; y++) {
            for (let x = centerX - impactRadius; x <= centerX + impactRadius; x++) {
                const wrapY = (y + this.rows) % this.rows;
                const wrapX = (x + this.cols) % this.cols;
                
                const dist = Math.sqrt(Math.pow(y - centerY, 2) + Math.pow(x - centerX, 2));
                if (dist <= impactRadius) {
                    if (this.earthGrid[wrapY][wrapX] !== STATE_EMPTY) impactCount++;
                    this.earthGrid[wrapY][wrapX] = STATE_RUINS;
                }
            }
        }
        
        // Dust cloud raises temp slightly and wipes resources
        this.resources = Math.max(0, this.resources - 20.0);
        this.globalTemp = Math.max(0, this.globalTemp - 0.5); // cooling from dust cloud!
        
        this.addLog(`IMPACT SUMMARY: Asteroid hit devastated center grid. Core resource silos wiped.`, "crisis");
        this.recalculatePopulations();
        this.updateStatsUI();
        this.render();
    }

    triggerSolarFlare() {
        this.addLog("SOLAR BURST: High energy coronal flare strikes planetary magnetosphere!", "crisis");
        
        // Destroys tech directly and turns some urban cells to rural
        const techLoss = Math.min(this.techPoints, 200 + this.techSpace * 0.5);
        this.techPoints = Math.max(0, this.techPoints - techLoss);
        this.techGreen = Math.max(0, this.techGreen - techLoss * 0.25);
        this.techSpace = Math.max(0, this.techSpace - techLoss * 0.25);
        this.techMedical = Math.max(0, this.techMedical - techLoss * 0.25);
        this.techDiplomacy = Math.max(0, this.techDiplomacy - techLoss * 0.25);
        
        let urbanDowngraded = 0;
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                if (this.earthGrid[y][x] === STATE_URBAN && Math.random() < 0.15) {
                    this.earthGrid[y][x] = STATE_RURAL;
                    urbanDowngraded++;
                }
            }
        }
        
        this.addLog(`SOLAR FLARE RESULTS: Grid fried. Lost ${techLoss.toFixed(0)} Tech points. Downgraded ${urbanDowngraded} Urban grid hubs.`, "crisis");
        this.recalculatePopulations();
        this.updateStatsUI();
        this.render();
    }

    // Conway's GoL neighborhood counts
    countNeighbors(grid, x, y, activeStates) {
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                if (dx === 0 && dy === 0) continue;
                
                let nx = x + dx;
                let ny = y + dy;
                
                // Toroidal wrap
                if (nx < 0) nx = this.cols - 1;
                else if (nx >= this.cols) nx = 0;
                
                if (ny < 0) ny = this.rows - 1;
                else if (ny >= this.rows) ny = 0;
                
                if (activeStates.includes(grid[ny][nx])) {
                    count++;
                }
            }
        }
        return count;
    }

    // Main Cellular Automata Engine Step
    evolveGrids() {
        // Target active cells that are count neighbors
        const earthActiveStates = [STATE_RURAL, STATE_URBAN, STATE_INFECTED];
        const spaceActiveStates = [STATE_SPACE_HABITAT];
        
        // Earth constraints modifiers
        const starve = this.resources <= 15;
        const zeroResources = this.resources <= 0;
        const tempCrisis = this.globalTemp > 1.5;
        const desertificationRisk = this.globalTemp > 3.0;
        
        // 1. Evolve Earth
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                const state = this.earthGrid[y][x];
                const neighbors = this.countNeighbors(this.earthGrid, x, y, earthActiveStates);
                
                if (state === STATE_EMPTY) {
                    // Standard Birth rule: exactly 3 neighbors spawns life
                    let canBirth = (neighbors === 3);
                    
                    // Starvation prevents birth
                    if (zeroResources) canBirth = false;
                    
                    // Climate Desertification prevents birth
                    if (desertificationRisk && Math.random() < (this.globalTemp - 3.0) * 0.15) {
                        canBirth = false;
                    }
                    
                    this.earthGridNext[y][x] = canBirth ? STATE_RURAL : STATE_EMPTY;
                } 
                else if (state === STATE_RURAL) {
                    let dies = false;
                    // Standard rules: under/over-population
                    if (neighbors < 2 || neighbors > 3) dies = true;
                    
                    // Resource competition starvation
                    if (starve && neighbors > 2) dies = true;
                    if (zeroResources && Math.random() < 0.1) dies = true;
                    
                    // Climate weather casualties
                    if (tempCrisis && Math.random() < (this.globalTemp - 1.5) * 0.03) {
                        this.earthGridNext[y][x] = STATE_RUINS;
                        continue;
                    }

                    if (dies) {
                        this.earthGridNext[y][x] = STATE_EMPTY;
                    } else {
                        // Urbanization Upgrade: if surrounded by neighbors, becomes high density urban
                        const upgradeChance = 0.05 + (1 - this.energyRenewableRatio) * 0.12;
                        if (neighbors === 3 && Math.random() < upgradeChance && !zeroResources) {
                            this.earthGridNext[y][x] = STATE_URBAN;
                        } else {
                            this.earthGridNext[y][x] = STATE_RURAL;
                        }
                    }
                } 
                else if (state === STATE_URBAN) {
                    let dies = false;
                    if (neighbors < 2 || neighbors > 3) dies = true;
                    
                    // Starvation limits
                    if (starve && neighbors > 2) dies = true;
                    if (zeroResources && Math.random() < 0.15) dies = true;
                    
                    // Climate disaster kills urban centers
                    if (tempCrisis && Math.random() < (this.globalTemp - 1.5) * 0.05) {
                        this.earthGridNext[y][x] = STATE_RUINS;
                        continue;
                    }

                    if (dies) {
                        this.earthGridNext[y][x] = STATE_EMPTY;
                    } else {
                        this.earthGridNext[y][x] = STATE_URBAN;
                    }
                } 
                else if (state === STATE_INFECTED) {
                    // Recovery vs. Fatality logic
                    const recoveryCoeff = 0.20 + (this.techMedical * 0.003) + (this.welfareSpending * 0.002);
                    const fatalityCoeff = Math.max(0.02, 0.16 - (this.techMedical * 0.001) - (this.welfareSpending * 0.001));
                    
                    const rand = Math.random();
                    if (rand < recoveryCoeff) {
                        // Recover to Urban or Rural
                        this.earthGridNext[y][x] = Math.random() < 0.4 ? STATE_URBAN : STATE_RURAL;
                    } else if (rand < recoveryCoeff + fatalityCoeff) {
                        // Dies of plague
                        this.earthGridNext[y][x] = STATE_RUINS;
                    } else {
                        // Remains infected
                        this.earthGridNext[y][x] = STATE_INFECTED;
                    }
                } 
                else if (state === STATE_RUINS) {
                    // Clearance: Ruins clear back to habitable empty space at 18% rate
                    this.earthGridNext[y][x] = (Math.random() < 0.18) ? STATE_EMPTY : STATE_RUINS;
                }
                
                // Pandemic contagion spread vector
                if (this.pandemicActive && (this.earthGridNext[y][x] === STATE_RURAL || this.earthGridNext[y][x] === STATE_URBAN)) {
                    const infectedNeighbors = this.countNeighbors(this.earthGrid, x, y, [STATE_INFECTED]);
                    if (infectedNeighbors > 0) {
                        const contagionRate = 0.12 - (this.techMedical * 0.0004);
                        if (Math.random() < (infectedNeighbors * contagionRate)) {
                            this.earthGridNext[y][x] = STATE_INFECTED;
                        }
                    }
                }
            }
        }
        
        // 2. Evolve Space
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                const state = this.spaceGrid[y][x];
                const neighbors = this.countNeighbors(this.spaceGrid, x, y, spaceActiveStates);
                
                if (state === STATE_EMPTY) {
                    // Standard Birth
                    let canBirth = (neighbors === 3);
                    this.spaceGridNext[y][x] = canBirth ? STATE_SPACE_HABITAT : STATE_EMPTY;
                } 
                else if (state === STATE_SPACE_HABITAT) {
                    let survives = (neighbors === 2 || neighbors === 3);
                    
                    // Space colonies require tech maintenance. If Earth collapsed or tech drops, colonies leak.
                    const techMaintenancePenalty = Math.max(0, 100 - this.techSpace) * 0.0025;
                    
                    if (!survives || Math.random() < techMaintenancePenalty) {
                        this.spaceGridNext[y][x] = STATE_EMPTY;
                    } else {
                        this.spaceGridNext[y][x] = STATE_SPACE_HABITAT;
                    }
                }
            }
        }
        
        // 3. Space launches (spawns habitats on space grid from active Earth bases)
        if (this.isSpaceUnlocked && this.allocSpace > 0 && activeCells > 0) {
            const launchProbability = this.allocSpace * 0.18; // Scales with space allocation
            if (Math.random() < launchProbability) {
                // Find a random location on the space grid to seed a colony
                const rx = Math.floor(Math.random() * this.cols);
                const ry = Math.floor(Math.random() * this.rows);
                if (this.spaceGridNext[ry][rx] === STATE_EMPTY) {
                    this.spaceGridNext[ry][rx] = STATE_SPACE_HABITAT;
                    this.addLog("Space Shuttle launched successfully. New colony habitat built.", "space-msg");
                }
            }
        }
        
        // Swap arrays
        this.earthGrid = this.earthGridNext;
        this.earthGridNext = Array(this.rows).fill(null).map(() => Array(this.cols).fill(STATE_EMPTY));
        
        this.spaceGrid = this.spaceGridNext;
        this.spaceGridNext = Array(this.rows).fill(null).map(() => Array(this.cols).fill(STATE_EMPTY));
    }

    // Graphics renderer
    render() {
        this.ctx.fillStyle = COLORS[STATE_EMPTY];
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        const grid = this.activeTab === 'earth' ? this.earthGrid : this.spaceGrid;
        if (!grid || grid.length === 0) return;
        
        // Render cells
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                const state = grid[y][x];
                if (state !== STATE_EMPTY) {
                    this.ctx.fillStyle = COLORS[state];
                    // Add 1px padding for grid lines
                    this.ctx.fillRect(
                        x * this.cellWidth + 1, 
                        y * this.cellHeight + 1, 
                        this.cellWidth - 1, 
                        this.cellHeight - 1
                    );
                    
                    // Add subtle glow to active cells
                    if (state === STATE_URBAN || state === STATE_SPACE_HABITAT) {
                        this.ctx.fillStyle = (state === STATE_URBAN) ? 'rgba(59, 130, 246, 0.15)' : 'rgba(34, 211, 238, 0.15)';
                        this.ctx.fillRect(
                            (x - 1) * this.cellWidth,
                            (y - 1) * this.cellHeight,
                            this.cellWidth * 3,
                            this.cellHeight * 3
                        );
                    }
                }
            }
        }
        
        // Render subtle grid overlay lines if canvas is zoomed enough
        if (this.cellWidth > 5) {
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
            this.ctx.lineWidth = 0.5;
            
            for (let i = 0; i <= this.cols; i++) {
                this.ctx.beginPath();
                this.ctx.moveTo(i * this.cellWidth, 0);
                this.ctx.lineTo(i * this.cellWidth, this.canvas.height);
                this.ctx.stroke();
            }
            for (let j = 0; j <= this.rows; j++) {
                this.ctx.beginPath();
                this.ctx.moveTo(0, j * this.cellHeight);
                this.ctx.lineTo(this.canvas.width, j * this.cellHeight);
                this.ctx.stroke();
            }
        }
    }

    // Initial Chart rendering
    initCharts() {
        if (typeof Chart === 'undefined') {
            console.warn("Chart.js is not loaded. Disabling graphs.");
            return;
        }
        const popCtx = document.getElementById('chart-population-resources').getContext('2d');
        const techCtx = document.getElementById('chart-tech-climate').getContext('2d');
        
        Chart.defaults.color = '#94a3b8';
        Chart.defaults.font.family = 'Outfit';

        this.charts.pop = new Chart(popCtx, {
            type: 'line',
            data: {
                labels: this.history.years,
                datasets: [
                    {
                        label: 'Earth Population (B)',
                        data: this.history.population,
                        borderColor: '#10b981',
                        backgroundColor: 'rgba(16, 185, 129, 0.05)',
                        borderWidth: 2,
                        yAxisID: 'yPop',
                        tension: 0.1,
                        fill: true
                    },
                    {
                        label: 'Resources (%)',
                        data: this.history.resources,
                        borderColor: '#3b82f6',
                        backgroundColor: 'transparent',
                        borderWidth: 2,
                        yAxisID: 'yRes',
                        tension: 0.1,
                        borderDash: [5, 5]
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#e2e8f0' } }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.03)' }
                    },
                    yPop: {
                        type: 'linear',
                        position: 'left',
                        title: { display: true, text: 'Population (Billions)', color: '#10b981' },
                        grid: { color: 'rgba(255, 255, 255, 0.03)' },
                        min: 0
                    },
                    yRes: {
                        type: 'linear',
                        position: 'right',
                        title: { display: true, text: 'Resources (%)', color: '#3b82f6' },
                        grid: { drawOnChartArea: false },
                        min: 0,
                        max: 100
                    }
                }
            }
        });

        this.charts.tech = new Chart(techCtx, {
            type: 'line',
            data: {
                labels: this.history.years,
                datasets: [
                    {
                        label: 'Climate Temp Anomaly (°C)',
                        data: this.history.temperature,
                        borderColor: '#ef4444',
                        backgroundColor: 'transparent',
                        borderWidth: 2,
                        yAxisID: 'yTemp',
                        tension: 0.1
                    },
                    {
                        label: 'Space Colonies Pop (M)',
                        data: this.history.spacePop,
                        borderColor: '#22d3ee',
                        backgroundColor: 'rgba(34, 211, 238, 0.05)',
                        borderWidth: 2,
                        yAxisID: 'ySpace',
                        tension: 0.1,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#e2e8f0' } }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.03)' }
                    },
                    yTemp: {
                        type: 'linear',
                        position: 'left',
                        title: { display: true, text: 'Temp Anomaly (°C)', color: '#ef4444' },
                        grid: { color: 'rgba(255, 255, 255, 0.03)' },
                        min: -0.5,
                        max: 6.0
                    },
                    ySpace: {
                        type: 'linear',
                        position: 'right',
                        title: { display: true, text: 'Colonies Population (Millions)', color: '#22d3ee' },
                        grid: { drawOnChartArea: false },
                        min: 0
                    }
                }
            }
        });
    }

    // Refresh charts datasets
    updateCharts() {
        if (typeof Chart === 'undefined' || !this.charts.pop || !this.charts.tech) return;
        
        this.charts.pop.data.labels = this.history.years;
        this.charts.pop.data.datasets[0].data = this.history.population;
        this.charts.pop.data.datasets[1].data = this.history.resources;
        
        this.charts.tech.data.labels = this.history.years;
        this.charts.tech.data.datasets[0].data = this.history.temperature;
        this.charts.tech.data.datasets[1].data = this.history.spacePop.map(p => p * 1000); // Scale space pop back to Millions
        
        this.charts.pop.update('none'); // Update without animation for rendering speed
        this.charts.tech.update('none');
    }

    // Display modal summary screen
    endSimulation(isVictory, descMsg) {
        this.isRunning = false;
        clearInterval(this.timer);
        this.timer = null;
        
        const btn = document.getElementById('btn-play-pause');
        btn.innerHTML = '<i class="fa-solid fa-play"></i> <span class="btn-text">Start</span>';
        btn.className = "btn btn-primary";
        
        const overlay = document.getElementById('game-overlay');
        const overlayTitle = document.getElementById('overlay-title');
        const overlayDesc = document.getElementById('overlay-desc');
        
        overlayTitle.innerText = isVictory ? "CIVILIZATION PRESERVED" : "CIVILIZATION EXTINCT";
        overlayTitle.className = isVictory ? "text-green" : "text-red";
        
        overlayDesc.innerText = descMsg;
        
        document.getElementById('summ-years').innerText = this.year;
        document.getElementById('summ-peak-pop').innerText = `${this.peakPopulation.toFixed(2)} B`;
        document.getElementById('summ-space').innerText = `${this.maxSpacePop.toFixed(0)} M`;
        document.getElementById('summ-tech').innerText = this.techPoints.toFixed(0);
        
        overlay.classList.remove('hidden');
    }
}

// Instantiate and load simulation on DOM Load
window.addEventListener('DOMContentLoaded', () => {
    const sim = new CivSimulation();
    sim.init();
    
    // Make simulation instance globally accessible for canvas click handling debugging
    window.simInstance = sim;
});
