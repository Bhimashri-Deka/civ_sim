# CivGoL - Civilization Survival Simulator (MVP)

CivGoL is an interactive, high-fidelity systems-dynamics web simulator that models the long-term survival of human civilization over the next 1,000 years. The engine is built on a **modified grid-based Conway's Game of Life (cellular automaton)** where global metrics (climate change, resource levels, pandemics, global tension) influence the local birth, survival, and death rules of cells, and the cell configuration in turn drives global variables.

## 🚀 Key Features

* **Dual-Grid Space Colonization**: Seed space habitats on a secondary off-world Space Grid once Space Tech reaches maturation (100+ points). Space colonies are immune to Earth's climate and disease outbreaks, serving as a civilizational backup.
* **Complex System Modelling**: Modulates population growth, fossil fuel vs. renewable transition, R&D funding splits, social healthcare budgets, biosecurity, and international cooperation.
* **Planetary Threat Gauge**: Real-time trackers mapping Global Temperature anomaly, Pandemic Contagion risks, and War Tension indicators.
* **Interactive Disaster Room**: Nuclear strikes, solar flares, meteor impacts, and super plagues can be manually injected to test civilizational resilience.
* **Historical Trends Plotting**: Dual-axis historical curves plotting Population, Resource levels, Temperature anomalies, and Space Colony growth over the 1,000-year timeline.
* **Click-to-Draw Sandbox**: Draw individual cells, Glider pioneer groups, or Pulsar metropolitan hubs in real-time.

---

## 🔬 Cellular Automaton States & Rules

### Cell States
* ⬛ **Empty (0)**: Uninhabited land or open space.
* 🟩 **Rural (1)**: Agricultural/low-density population. Emits low carbon, moderate resource draw.
* 🟦 **Urban (2)**: High-density metropolitan center. Accelerates technology generation, but draws heavy resources and generates high emissions.
* 🟧 **Infected (3)**: Plagued sectors that infect neighboring active cells. Can either die (ruins) or recover based on medical technology.
* 🟫 **Ruins (4)**: Destructed or desertified sectors (post-war/climate disaster). Remains dead for a cooldown before decaying back to empty arable land.
* 🟦 **Space Habitat (5)**: Sealed off-world colonies. Requires space tech maintenance, immune to Earth disasters.

### Dynamic Transition Rules
1. **Birth**: An empty Earth cell births a `Rural` cell if surrounded by exactly 3 active neighbors (unless blocked by zero resources or runaway climate desertification).
2. **Survival**: Active cells survive if they have 2 or 3 active neighbors. 
3. **Starvation (Resource Scarcity)**: If global resources drop below 15%, cells require a minimum of 2 neighbors and have a flat probability of dying from starvation.
4. **Urbanization**: A `Rural` cell with exactly 3 neighbors has a chance of upgrading to an `Urban` center, accelerated by fossil-fuel economic investments.
5. **Climate Casualties**: As global temperatures rise, cells have a random chance to die and turn into `Ruins` (representing droughts, floods, or heat waves).
6. **Pandemic Transmission**: Active cells adjacent to `Infected` cells catch the plague based on global density levels, mitigated by medicine levels.

---

## ⚙️ Running Locally

Since the application is built on static HTML5, CSS3, and Vanilla JS, it requires no installation dependencies.

1. Clone or open the folder on your local computer.
2. Start a local static file server:
   ```bash
   npx http-server -p 8080
   ```
3. Open your browser and navigate to:
   **[http://127.0.0.1:8080/](http://127.0.0.1:8080/)**

---

## 🛠️ Project Roadmap
* **v1.0.0 (MVP)**: Initial Release. Core engine, sliders, single canvas grid, crisis command centers, event chronicle log.
* **Future Versions**:
  * Multiplayer Cooperation Mode.
  * Localized region labels (different continents with varying starting policies).
  * Advanced policy cards and random historical events (e.g., Ice Age, Fusion Breakthrough, AI Singularity).
