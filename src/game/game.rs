use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque, hash_map::Entry};
use tsify::Tsify;
use wasm_bindgen::prelude::*;
use crate::game::error::GameError;
use crate::game::market::{AutoSellRule, Market, MarketConfig, Rng, TradeQuote};

/// Money the player starts with.
const STARTING_MONEY: f64 = 100.0;

/// Each additional copy of a building type costs this much more than the previous one.
const BUILDING_COST_GROWTH: f64 = 1.08;

/// Fraction of the purchase price refunded when a building is removed.
const BUILDING_REFUND_RATIO: f64 = 0.5;

/// Represents a resource in the game.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct Resource {
    name: String,
    market: MarketConfig,
}

/// Represents a specific amount of a resource.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct ResourceAmount {
    amount: i32,
    resource: String,
}

/// Represents a process that can be run in a building.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct Process {
    name: String,
    duration: f64,
    power_consumption: f64,
    power_generation: f64,
    inputs: Vec<ResourceAmount>,
    outputs: Vec<ResourceAmount>,
}

/// Represents a building in the game.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct Building {
    name: String,
    process_options: Vec<String>,
    /// Base money cost of the first copy; later copies grow by `BUILDING_COST_GROWTH`.
    cost: f64,
}

/// Represents an instance of a process running in a building.
/// This is used to track the state of a process, including its progress and efficiency.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInstance {
    name: String,
    power_consumption: f64,
    power_generation: f64,
    /// If the process consumes power, this represents the amount of power currently allocated to it.
    /// If the process produces power, this represents the amount of power currently being generated.
    power_allocated: f64,
    inputs: Vec<ResourceAmount>,
    outputs: Vec<ResourceAmount>,
    duration: f64,
    elapsed: f64,
}

/// Represents a group of buildings running the same process.
/// This struct is used to track the state of a building group, including the number of active and pending buildings, as well as the total count of buildings in the group.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct BuildingGroupInstance {
    name: String,
    process: ProcessInstance,
    total_count: u32,
    /// The number of buildings running the process.
    /// Some buildings will not be active if there are not enough resources to run the process.
    active_count: u32,
    cycle_speed_mult: f64,
    enabled: bool,
    /// Locally buffered input resources, topped up via fair allocation; capped at amount * total_count per resource.
    input_buffer: HashMap<String, i32>,
}


impl BuildingGroupInstance {

    /// Count how many buildings in the group can start with the available resources in the input buffer.
    pub fn count_startable(&self) -> u32 {
        if !self.enabled {
            return 0;
        }

        let requested = self.total_count;
        let cost = &self.process.inputs;
        let inventory = &self.input_buffer;

        if requested == 0 || cost.is_empty() {
            return requested;
        }

        cost.iter().fold(requested, |max_count, item| {
            if item.amount <= 0 {
                return max_count;
            }
            let available = inventory.get(&item.resource).copied().unwrap_or(0);
            let affordable = (available / item.amount).max(0) as u32;
            max_count.min(affordable)
        })
    }

}


#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(from_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct JSONGameData {
    resources: Vec<Resource>,
    processes: Vec<Process>,
    buildings: Vec<Building>,
}

#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    production_buildings: Vec<Building>,
    generation_buildings: Vec<Building>,
    building_entries: Vec<(String, String)>,
}

#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct GameData {
    resources: HashMap<String, Resource>,
    processes: HashMap<String, Process>,
    buildings: HashMap<String, Building>,
}

#[derive(Tsify, Serialize, Deserialize, Clone, Default)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct ThroughputData {
    produced: i32,
    consumed: i32,
}

#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct ThroughputDataPoint {
    timestamp: f64,
    produced: i32,
    consumed: i32,
}

#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct ThroughputChartData {
    resource_name: String,
    current_amount: i32,
    current_production_rate: i32,
    average_production_rate: f64,
    current_consumption_rate: i32,
    average_consumption_rate: f64,
    current_net_rate: i32,
    average_net_rate: f64,
    points: Vec<ThroughputDataPoint>,
}

#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct InventoryEntry {
    resource: String,
    amount: i32,
}

#[derive(Tsify, Serialize, Deserialize, Clone, Copy, Default)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct PowerData {
    maximum_power_consumption: f64,
    maximum_power_production: f64,
    current_power_consumption: f64,
    current_power_production: f64,
}

#[derive(Tsify, Serialize, Deserialize, Clone, Copy, Default)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct PowerDataPoint {
    timestamp: f64,
    maximum_power_consumption: f64,
    maximum_power_production: f64,
    current_power_consumption: f64,
    current_power_production: f64,
}

#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct PowerChartData {
    name: String,
    maximum_power_consumption: f64,
    maximum_power_production: f64,
    maximum_net_power: f64,
    // No need to track average maximum power since it is currently only being
    // changed via a player-controlled action (building switch)
    current_power_consumption: f64,
    current_power_production: f64,
    current_net_power: f64,
    average_power_consumption: f64,
    average_power_production: f64,
    average_net_power: f64,
    points: Vec<PowerDataPoint>,
}

/// One sample of a resource market's price over a sample interval.
#[derive(Tsify, Serialize, Deserialize, Clone, Copy)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct PricePoint {
    timestamp: f64,
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    /// Fair price at the end of the interval.
    fair: f64,
    /// Units traded (bought and sold) during the interval.
    volume: i32,
}

/// Snapshot of one resource market for the UI.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct MarketData {
    resource_name: String,
    symbol: String,
    price: f64,
    fair_price: f64,
    base_price: f64,
    /// Sweet-spot sell rate in units per second.
    demand: f64,
    spread: f64,
    /// Overhang relative to market depth; 1.0 equals steady selling at `demand`.
    saturation: f64,
    /// Relative price change over the sample window.
    change: f64,
    /// Units the player holds.
    amount: i32,
    auto_sell: Option<AutoSellRule>,
    points: Vec<PricePoint>,
}

/// Money flow over one sample interval.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct FinancePoint {
    timestamp: f64,
    /// Money earned from sales.
    revenue: f64,
    /// Money spent buying resources.
    purchases: f64,
    /// Money spent on buildings, net of refunds.
    construction: f64,
    /// Balance at the end of the interval.
    balance: f64,
    /// Sales revenue by resource name.
    revenue_by_resource: HashMap<String, f64>,
}

/// Finance summary for the dashboard.
#[derive(Tsify, Serialize, Deserialize, Clone)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct FinanceChartData {
    balance: f64,
    total_revenue: f64,
    total_purchases: f64,
    total_construction: f64,
    current_revenue_rate: f64,
    average_revenue_rate: f64,
    average_spend_rate: f64,
    average_net_rate: f64,
    /// Sales revenue by resource over the sample window.
    revenue_by_resource: HashMap<String, f64>,
    points: Vec<FinancePoint>,
}

#[derive(Clone, Copy)]
struct PriceWindow {
    open: f64,
    high: f64,
    low: f64,
    volume: i32,
}

impl PriceWindow {
    fn starting_at(price: f64) -> PriceWindow {
        PriceWindow { open: price, high: price, low: price, volume: 0 }
    }

    fn observe(&mut self, price: f64) {
        self.high = self.high.max(price);
        self.low = self.low.min(price);
    }
}

#[derive(Default)]
struct FinanceWindow {
    revenue: f64,
    purchases: f64,
    construction: f64,
    revenue_by_resource: HashMap<String, f64>,
}

/// Represents the state of the game, including the player's inventory, constructed buildings, and available processes.
#[wasm_bindgen]
pub struct Game {
    /// The current inventory.
    /// Uses the resource name to keep track of the quantity of that resource in the inventory.
    /// Represented as a HashMap for efficient lookups and updates of item quantities.
    inventory: HashMap<String, i32>,

    /// The currently constructed buildings and the processes they are currently running.
    buildings: HashMap<(String, String), BuildingGroupInstance>,

    /// The length of the sample window for tracking throughput and power data.
    sample_length: usize,

    /// The interval at which samples are taken for tracking throughput and power data.
    sample_interval: f64,

    /// Accumulator for tracking the flow of resources produced and consumed during a single tick of the game.
    throughput_data: HashMap<String, ThroughputData>,

    /// Tracker for the flow of resources over time, allowing for historical analysis of resource production and consumption.
    throughput_tracker: HashMap<String, VecDeque<ThroughputDataPoint>>,

    /// Internal variable for tracking power information
    power_data: PowerData,

    /// Internal variable for tracking power history over time
    power_tracker: VecDeque<PowerDataPoint>,

    /// Lookup table for all the data loaded into the game.
    data: GameData,

    /// Internal database for game data
    catalog: Catalog,

    /// Resource names in the order they are declared in the game data.
    resource_order: Vec<String>,

    /// The player's money.
    money: f64,

    /// One market per resource.
    markets: HashMap<String, Market>,

    /// Random source for market price movement.
    rng: Rng,

    /// Auto-sell rules by resource.
    auto_sell: HashMap<String, AutoSellRule>,

    /// Fractional units owed to auto-sell, carried across ticks.
    auto_sell_carry: HashMap<String, f64>,

    /// Open/high/low/volume accumulators for the current sample interval.
    price_window: HashMap<String, PriceWindow>,

    /// Price history by resource.
    price_tracker: HashMap<String, VecDeque<PricePoint>>,

    /// Money flow accumulator for the current sample interval.
    finance_window: FinanceWindow,

    /// Money flow history.
    finance_tracker: VecDeque<FinancePoint>,

    total_revenue: f64,
    total_purchases: f64,
    total_construction: f64,
}


#[wasm_bindgen]
impl Game {

    #[wasm_bindgen(constructor)]
    pub fn new(
        #[wasm_bindgen(js_name = "jsonData")]
        json_data: JSONGameData,
        #[wasm_bindgen(js_name = "sampleLength")]
        sample_length: usize,
        #[wasm_bindgen(js_name = "sampleInterval")]
        sample_interval: f64,
        // Seed for market randomness. Passed as a number since u64 would require a BigInt.
        #[wasm_bindgen(js_name = "seed")]
        seed: f64,
    ) -> Game {
        let data = Self::create_data_from(&json_data);
        let catalog = Self::create_catalog_from(&json_data, &data);
        let power_tracker = Self::create_power_tracker_from(sample_length, sample_interval as u32);
        let resource_order: Vec<String> = json_data.resources.iter().map(|r| r.name.clone()).collect();
        let markets: HashMap<String, Market> = json_data
            .resources
            .iter()
            .map(|r| (r.name.clone(), Market::new(r.market.clone())))
            .collect();
        let price_window = markets
            .iter()
            .map(|(name, market)| (name.clone(), PriceWindow::starting_at(market.mid())))
            .collect();
        let price_tracker = markets
            .iter()
            .map(|(name, market)| {
                let price = market.mid();
                let points = (0..sample_length)
                    .map(|i| PricePoint {
                        timestamp: -(((sample_length - 1 - i) as f64) * sample_interval),
                        open: price,
                        high: price,
                        low: price,
                        close: price,
                        fair: market.fair,
                        volume: 0,
                    })
                    .collect();
                (name.clone(), points)
            })
            .collect();
        let finance_tracker = (0..sample_length)
            .map(|i| FinancePoint {
                timestamp: -(((sample_length - 1 - i) as f64) * sample_interval),
                revenue: 0.0,
                purchases: 0.0,
                construction: 0.0,
                balance: STARTING_MONEY,
                revenue_by_resource: HashMap::new(),
            })
            .collect();
        Game {
            resource_order,
            money: STARTING_MONEY,
            markets,
            rng: Rng::new(seed.abs() as u64),
            auto_sell: HashMap::new(),
            auto_sell_carry: HashMap::new(),
            price_window,
            price_tracker,
            finance_window: FinanceWindow::default(),
            finance_tracker,
            total_revenue: 0.0,
            total_purchases: 0.0,
            total_construction: 0.0,
            inventory: HashMap::new(),
            buildings: HashMap::new(),
            sample_length,
            sample_interval,
            throughput_data: HashMap::new(),
            throughput_tracker: HashMap::new(),
            power_data: PowerData::default(),
            power_tracker,
            data,
            catalog,
        }
    }

    #[wasm_bindgen(getter)]
    pub fn inventory(&self) -> Vec<InventoryEntry> {
        self.inventory
            .iter()
            .map(|(k, v)| InventoryEntry {
                resource: k.clone(),
                amount: *v,
            })
            .collect()
    }

    #[wasm_bindgen(getter)]
    pub fn buildings(&self) -> Vec<BuildingGroupInstance> {
        self.buildings.values().cloned().collect()
    }

    #[wasm_bindgen(getter)]
    pub fn data(&self) -> GameData {
        self.data.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn catalog(&self) -> Catalog {
        self.catalog.clone()
    }

    /// Adds (positive `count`) or removes (negative `count`) buildings from a group.
    /// Adding charges money with escalating cost and builds as many as the player can afford.
    /// Removing refunds part of the price. Returns the number of buildings actually added or removed.
    #[wasm_bindgen(js_name = "addBuilding")]
    pub fn add_building(
        &mut self,
        #[wasm_bindgen(js_name = "buildingName")]
        building_name: &str,
        #[wasm_bindgen(js_name = "processName")]
        process_name: &str,
        #[wasm_bindgen(js_name = "count")]
        count: i32,
    ) -> Result<u32, JsError> {
        if count == 0 {
            return Ok(0);
        }

        // Retrieve the building from the game data, returning an error if it doesn't exist.
        let building = self.data.buildings.get(building_name)
            .ok_or_else(|| GameError::BuildingNotFound {
                building_name: building_name.to_string(),
            })?;
        let base_cost = building.cost;
        let owned = self.owned_count(building_name);
        let key = (building_name.to_string(), process_name.to_string());

        if count > 0 {
            // Check that the process exists and is compatible before charging anything.
            let process = self.data.processes.get(process_name)
                .ok_or_else(|| GameError::ProcessNotFound {
                    process_name: process_name.to_string(),
                })?;
            building.process_options
                .iter()
                .any(|p| p == process_name)
                .then_some(())
                .ok_or_else(|| GameError::IncompatibleProcess {
                    building_name: building_name.to_string(),
                    process_name: process_name.to_string(),
                })?;

            let buildable = Self::max_affordable_copies(base_cost, owned, count as u32, self.money);
            if buildable == 0 {
                return Ok(0);
            }
            let price = Self::copies_cost(base_cost, owned, buildable);
            self.money -= price;
            self.finance_window.construction += price;
            self.total_construction += price;

            match self.buildings.entry(key) {
                Entry::Occupied(mut entry) => {
                    // Group already exists: add the new buildings as idle, leaving the running cycle unaffected.
                    let group = entry.get_mut();
                    group.total_count = group.total_count.saturating_add(buildable);
                },
                Entry::Vacant(entry) => {
                    entry.insert(BuildingGroupInstance {
                        name: building_name.to_string(),
                        process: ProcessInstance {
                            name: process_name.to_string(),
                            power_consumption: process.power_consumption,
                            power_generation: process.power_generation,
                            power_allocated: 0.0,
                            inputs: process.inputs.clone(),
                            outputs: process.outputs.clone(),
                            duration: process.duration,
                            elapsed: 0.0,
                        },
                        total_count: buildable,
                        active_count: 0,
                        cycle_speed_mult: 1.0,
                        enabled: true,
                        input_buffer: HashMap::new(),
                    });
                }
            }
            Ok(buildable)
        } else {
            let Entry::Occupied(mut entry) = self.buildings.entry(key) else {
                return Ok(0);
            };
            let group = entry.get_mut();
            let count_to_remove = count.unsigned_abs().min(group.total_count);
            let from_active = count_to_remove.min(group.active_count);

            group.active_count = group.active_count.saturating_sub(from_active);
            group.total_count = group.total_count.saturating_sub(count_to_remove);

            // Buffer capacity shrinks with total_count; drop any amount that no longer fits.
            let total_count = group.total_count as i32;
            for input in &group.process.inputs {
                let max_amount = input.amount.saturating_mul(total_count);
                if let Some(buffered) = group.input_buffer.get_mut(&input.resource) {
                    if *buffered > max_amount {
                        *buffered = max_amount;
                    }
                }
            }

            if group.total_count == 0 {
                entry.remove();
            }

            // Refund part of what the most recently built copies cost.
            let refund = BUILDING_REFUND_RATIO
                * Self::copies_cost(base_cost, owned.saturating_sub(count_to_remove), count_to_remove);
            self.money += refund;
            self.finance_window.construction -= refund;
            self.total_construction -= refund;

            Ok(count_to_remove)
        }
    }

    /// Total price of the next `count` copies of a building type, given how many the player owns.
    #[wasm_bindgen(js_name = "buildingCost")]
    pub fn building_cost(
        &self,
        #[wasm_bindgen(js_name = "buildingName")]
        building_name: &str,
        #[wasm_bindgen(js_name = "count")]
        count: u32,
    ) -> Result<f64, JsError> {
        let building = self.data.buildings.get(building_name)
            .ok_or_else(|| GameError::BuildingNotFound {
                building_name: building_name.to_string(),
            })?;
        Ok(Self::copies_cost(building.cost, self.owned_count(building_name), count))
    }

    #[wasm_bindgen(getter)]
    pub fn money(&self) -> f64 {
        self.money
    }

    /// Debug helper: grant (or remove) money.
    #[wasm_bindgen(js_name = "addMoney")]
    pub fn add_money(&mut self, amount: f64) {
        if amount.is_finite() {
            self.money += amount;
        }
    }

    /// Debug helper: forget all money flow so far, keeping the current balance as the new start.
    /// Used after scripted setup (like the demo build) so it doesn't show up as spending.
    #[wasm_bindgen(js_name = "resetFinanceHistory")]
    pub fn reset_finance_history(&mut self) {
        self.total_revenue = 0.0;
        self.total_purchases = 0.0;
        self.total_construction = 0.0;
        self.finance_window = FinanceWindow::default();
        let balance = self.money;
        for point in self.finance_tracker.iter_mut() {
            point.revenue = 0.0;
            point.purchases = 0.0;
            point.construction = 0.0;
            point.balance = balance;
            point.revenue_by_resource.clear();
        }
    }

    /// Price a trade without executing it. Positive `quantity` buys, negative sells.
    #[wasm_bindgen(js_name = "quoteTrade")]
    pub fn quote_trade(
        &self,
        #[wasm_bindgen(js_name = "resourceName")]
        resource_name: &str,
        #[wasm_bindgen(js_name = "quantity")]
        quantity: i32,
    ) -> Result<TradeQuote, JsError> {
        let market = self.market(resource_name)?;
        Ok(if quantity >= 0 {
            market.quote_buy(quantity)
        } else {
            market.quote_sell(quantity.saturating_neg())
        })
    }

    /// Sell `quantity` units from inventory.
    #[wasm_bindgen(js_name = "sell")]
    pub fn sell(
        &mut self,
        #[wasm_bindgen(js_name = "resourceName")]
        resource_name: &str,
        #[wasm_bindgen(js_name = "quantity")]
        quantity: i32,
    ) -> Result<TradeQuote, JsError> {
        self.market(resource_name)?;
        let available = self.inventory.get(resource_name).copied().unwrap_or(0);
        if quantity <= 0 || quantity > available {
            return Err(GameError::InsufficientResources {
                resource_name: resource_name.to_string(),
                requested: quantity,
                available,
            }.into());
        }
        Ok(self.execute_sell(resource_name, quantity))
    }

    /// Buy `quantity` units into inventory.
    #[wasm_bindgen(js_name = "buy")]
    pub fn buy(
        &mut self,
        #[wasm_bindgen(js_name = "resourceName")]
        resource_name: &str,
        #[wasm_bindgen(js_name = "quantity")]
        quantity: i32,
    ) -> Result<TradeQuote, JsError> {
        let quote = self.market(resource_name)?.quote_buy(quantity.max(0));
        if quantity <= 0 || quote.total > self.money {
            return Err(GameError::InsufficientFunds {
                required: quote.total,
                available: self.money,
            }.into());
        }
        if let Some(market) = self.markets.get_mut(resource_name) {
            market.apply_buy(quantity);
        }
        self.money -= quote.total;
        *self.inventory.entry(resource_name.to_string()).or_insert(0) += quantity;
        self.finance_window.purchases += quote.total;
        self.total_purchases += quote.total;
        if let Some(window) = self.price_window.get_mut(resource_name) {
            window.volume += quantity;
        }
        Ok(quote)
    }

    /// The most units of a resource the player can currently afford.
    #[wasm_bindgen(js_name = "maxAffordable")]
    pub fn max_affordable(
        &self,
        #[wasm_bindgen(js_name = "resourceName")]
        resource_name: &str,
    ) -> Result<i32, JsError> {
        Ok(self.market(resource_name)?.max_affordable_buy(self.money))
    }

    /// Set or clear (`undefined`) the auto-sell rule for a resource.
    #[wasm_bindgen(js_name = "setAutoSell")]
    pub fn set_auto_sell(
        &mut self,
        #[wasm_bindgen(js_name = "resourceName")]
        resource_name: &str,
        #[wasm_bindgen(js_name = "rule")]
        rule: Option<AutoSellRule>,
    ) -> Result<(), JsError> {
        self.market(resource_name)?;
        self.auto_sell_carry.remove(resource_name);
        match rule {
            Some(rule) => {
                self.auto_sell.insert(resource_name.to_string(), AutoSellRule {
                    reserve: rule.reserve.max(0),
                    min_price: rule.min_price.max(0.0),
                    max_rate: rule.max_rate.max(0.0),
                });
            }
            None => {
                self.auto_sell.remove(resource_name);
            }
        }
        Ok(())
    }

    #[wasm_bindgen(js_name = "getMarketData")]
    pub fn get_market_data(&self) -> Vec<MarketData> {
        self.resource_order
            .iter()
            .filter_map(|name| {
                let market = self.markets.get(name)?;
                let points: Vec<PricePoint> = self
                    .price_tracker
                    .get(name)
                    .map(|p| p.iter().copied().collect())
                    .unwrap_or_default();
                let price = market.mid();
                let first = points.first().map(|p| p.close).unwrap_or(price);
                let change = if first > 0.0 { price / first - 1.0 } else { 0.0 };
                Some(MarketData {
                    resource_name: name.clone(),
                    symbol: market.config.symbol.clone(),
                    price,
                    fair_price: market.fair,
                    base_price: market.config.base_price,
                    demand: market.config.demand,
                    spread: market.config.spread,
                    saturation: market.saturation(),
                    change,
                    amount: self.inventory.get(name).copied().unwrap_or(0),
                    auto_sell: self.auto_sell.get(name).copied(),
                    points,
                })
            })
            .collect()
    }

    #[wasm_bindgen(js_name = "sampleMarketData")]
    pub fn sample_market_data(
        &mut self,
        #[wasm_bindgen(js_name = "timestamp")]
        timestamp: f64,
    ) {
        for (name, market) in &self.markets {
            let close = market.mid();
            let window = self
                .price_window
                .insert(name.clone(), PriceWindow::starting_at(close))
                .unwrap_or_else(|| PriceWindow::starting_at(close));
            let tracker = self.price_tracker.entry(name.clone()).or_default();
            tracker.push_back(PricePoint {
                timestamp,
                open: window.open,
                high: window.high.max(close),
                low: window.low.min(close),
                close,
                fair: market.fair,
                volume: window.volume,
            });
            while tracker.len() > self.sample_length {
                tracker.pop_front();
            }
        }

        let window = std::mem::take(&mut self.finance_window);
        self.finance_tracker.push_back(FinancePoint {
            timestamp,
            revenue: window.revenue,
            purchases: window.purchases,
            construction: window.construction,
            balance: self.money,
            revenue_by_resource: window.revenue_by_resource,
        });
        while self.finance_tracker.len() > self.sample_length {
            self.finance_tracker.pop_front();
        }
    }

    #[wasm_bindgen(js_name = "getFinanceChartData")]
    pub fn get_finance_chart_data(&self) -> FinanceChartData {
        let points: Vec<FinancePoint> = self.finance_tracker.iter().cloned().collect();
        let seconds = (self.sample_length as f64 * self.sample_interval / 1000.0).max(1e-9);
        let interval_seconds = (self.sample_interval / 1000.0).max(1e-9);
        let revenue: f64 = points.iter().map(|p| p.revenue).sum();
        let spend: f64 = points.iter().map(|p| p.purchases + p.construction).sum();
        let mut revenue_by_resource = HashMap::<String, f64>::new();
        for point in &points {
            for (name, amount) in &point.revenue_by_resource {
                *revenue_by_resource.entry(name.clone()).or_insert(0.0) += amount;
            }
        }
        FinanceChartData {
            balance: self.money,
            total_revenue: self.total_revenue,
            total_purchases: self.total_purchases,
            total_construction: self.total_construction,
            current_revenue_rate: points.last().map(|p| p.revenue).unwrap_or(0.0) / interval_seconds,
            average_revenue_rate: revenue / seconds,
            average_spend_rate: spend / seconds,
            average_net_rate: (revenue - spend) / seconds,
            revenue_by_resource,
            points,
        }
    }

    #[wasm_bindgen(js_name = "setBuildingCycleSpeed")]
    pub fn set_building_cycle_speed(
        &mut self,
        #[wasm_bindgen(js_name = "buildingName")]
        building_name: &str,
        #[wasm_bindgen(js_name = "processName")]
        process_name: &str,
        #[wasm_bindgen(js_name = "cycleSpeedMult")]
        cycle_speed_mult: f64
    ) {

        self.buildings
            .entry((building_name.to_string(), process_name.to_string()))
            .and_modify(|bgi| bgi.cycle_speed_mult = cycle_speed_mult);


    }

    #[wasm_bindgen(js_name = "setBuildingEnabled")]
    pub fn set_building_enabled(
        &mut self,
        #[wasm_bindgen(js_name = "buildingName")]
        building_name: &str,
        #[wasm_bindgen(js_name = "processName")]
        process_name: &str,
        #[wasm_bindgen(js_name = "enabled")]
        enabled: bool
    ) {

        self.buildings
            .entry((building_name.to_string(), process_name.to_string()))
            .and_modify(|bgi| bgi.enabled = enabled);

    }

    #[wasm_bindgen(js_name = "tick")]
    pub fn tick(
        &mut self,
        #[wasm_bindgen(js_name = "deltaMs")]
        delta_ms: f64
    ) -> bool {

        if delta_ms <= 0.0 || !delta_ms.is_finite() {
            return false;
        }

        // Distribute contested input resources into each group's buffer before groups try to start.
        self.tick_resource_allocation();

        // Auto-sell only what is left after buildings have topped up their input buffers.
        self.tick_auto_sell(delta_ms / 1000.0);

        // Distribute power for the current game tick
        self.tick_power_allocation();

        // Tick resource production for all building groups and determine if any state has changed.
        let changed = self.tick_resource_production(delta_ms);

        // Move market prices.
        self.tick_markets(delta_ms / 1000.0);

        changed
    }

    #[wasm_bindgen(js_name = "getThroughputChartData")]
    pub fn get_throughput_chart_data(&self) -> Vec<ThroughputChartData> {
        let mut series = Vec::<ThroughputChartData>::new();

        for resource_name in self.data.resources.keys() {
            let points = self
                .throughput_tracker
                .get(resource_name)
                .cloned()
                .unwrap_or_else(|| vec![ThroughputDataPoint {
                    timestamp: 0.0,
                    produced: 0,
                    consumed: 0,
                }; self.sample_length].into());

            let current_amount = *self.inventory.get(resource_name).unwrap_or(&0);
            let current_production_rate = points.iter().last().map(|p| p.produced).unwrap_or(0);
            let average_production_rate = points.iter().map(|p| p.produced).sum::<i32>() as f64 / self.sample_length as f64;
            let current_consumption_rate = points.iter().last().map(|p| p.consumed).unwrap_or(0);
            let average_consumption_rate = points.iter().map(|p| p.consumed).sum::<i32>() as f64 / self.sample_length as f64;
            let current_net_rate = current_production_rate + current_consumption_rate;
            let average_net_rate = average_production_rate + average_consumption_rate;

            series.push(ThroughputChartData {
                resource_name: resource_name.clone(),
                current_amount,
                current_production_rate,
                average_production_rate,
                current_consumption_rate,
                average_consumption_rate,
                current_net_rate,
                average_net_rate,
                points: points.into(),
            });
        }

        series
    }

    #[wasm_bindgen(js_name = "sampleThroughputData")]
    pub fn sample_throughput_data(&mut self, timestamp: f64) {
        let throughput_data = std::mem::take(&mut self.throughput_data);

        for resource_name in self.data.resources.keys() {
            let sampled = throughput_data.get(resource_name).cloned().unwrap_or_default();
            let tracker = self
                .throughput_tracker
                .entry(resource_name.clone())
                .or_insert_with(|| {
                    (0..self.sample_length)
                        .map(|i| ThroughputDataPoint {
                            timestamp: timestamp - (((self.sample_length - 1 - i) as f64) * self.sample_interval),
                            produced: 0,
                            consumed: 0,
                        })
                        .collect()
                }); // Initialize with default points if not present
            tracker.push_back(ThroughputDataPoint {
                timestamp,
                produced: sampled.produced,
                consumed: sampled.consumed,
            });
            while tracker.len() > self.sample_length {
                tracker.pop_front();
            }
            self.throughput_data.insert(resource_name.clone(), ThroughputData::default()); // Reset flow for the next tick
        }
    }

    #[wasm_bindgen(js_name = "getPowerChartData")]
    pub fn get_power_chart_data(&self) -> PowerChartData {
        let points = self.power_tracker.iter().cloned().collect::<Vec<_>>();
        let maximum_power_consumption = points.iter().last().map(|p| p.maximum_power_consumption).unwrap_or(0.0);
        let maximum_power_production = points.iter().last().map(|p| p.maximum_power_production).unwrap_or(0.0);
        let maximum_net_power = maximum_power_production + maximum_power_consumption;
        let current_power_consumption = points.iter().last().map(|p| p.current_power_consumption).unwrap_or(0.0);
        let current_power_production = points.iter().last().map(|p| p.current_power_production).unwrap_or(0.0);
        let current_net_power = current_power_production + current_power_consumption;
        let average_power_consumption = points.iter().map(|p| p.current_power_consumption).sum::<f64>() / self.sample_length as f64;
        let average_power_production = points.iter().map(|p| p.current_power_production).sum::<f64>() / self.sample_length as f64;
        let average_net_power = average_power_production + average_power_consumption;

        PowerChartData {
            name: "Power Information".into(),
            maximum_power_consumption,
            maximum_power_production,
            maximum_net_power,
            current_power_consumption,
            current_power_production,
            current_net_power,
            average_power_consumption,
            average_power_production,
            average_net_power,
            points,
        }
    }

    #[wasm_bindgen(js_name = "samplePowerData")]
    pub fn sample_power_data(
        &mut self,
        #[wasm_bindgen(js_name = "timestamp")]
        timestamp: f64
    ) {
        self.power_tracker.push_back(PowerDataPoint {
            timestamp,
            maximum_power_consumption: self.power_data.maximum_power_consumption,
            maximum_power_production: self.power_data.maximum_power_production,
            current_power_consumption: self.power_data.current_power_consumption,
            current_power_production: self.power_data.current_power_production,
        });
        self.power_tracker.pop_front();
    }
}


impl Game {
    fn market(&self, resource_name: &str) -> Result<&Market, GameError> {
        self.markets.get(resource_name).ok_or_else(|| GameError::UnknownMarket {
            resource_name: resource_name.to_string(),
        })
    }

    /// Number of buildings of a type the player owns, across all processes.
    fn owned_count(&self, building_name: &str) -> u32 {
        self.buildings
            .values()
            .filter(|group| group.name == building_name)
            .map(|group| group.total_count)
            .sum()
    }

    /// Price of `count` copies when `owned` are already built: base * g^owned * (g^count - 1) / (g - 1).
    fn copies_cost(base_cost: f64, owned: u32, count: u32) -> f64 {
        if count == 0 || base_cost <= 0.0 {
            return 0.0;
        }
        let g = BUILDING_COST_GROWTH;
        base_cost * g.powi(owned as i32) * (g.powi(count as i32) - 1.0) / (g - 1.0)
    }

    /// The most copies (up to `requested`) affordable with `money`.
    fn max_affordable_copies(base_cost: f64, owned: u32, requested: u32, money: f64) -> u32 {
        if base_cost <= 0.0 {
            return requested;
        }
        let g = BUILDING_COST_GROWTH;
        // Solve base * g^owned * (g^k - 1) / (g - 1) <= money for k.
        let first = base_cost * g.powi(owned as i32);
        let k = ((money * (g - 1.0) / first + 1.0).ln() / g.ln()).floor();
        let mut k = (k.max(0.0) as u32).min(requested);
        while k > 0 && Self::copies_cost(base_cost, owned, k) > money + 1e-9 {
            k -= 1;
        }
        k
    }

    fn execute_sell(&mut self, resource_name: &str, quantity: i32) -> TradeQuote {
        let Some(market) = self.markets.get_mut(resource_name) else {
            return TradeQuote::default();
        };
        let quote = market.quote_sell(quantity);
        market.apply_sell(quantity);
        *self.inventory.entry(resource_name.to_string()).or_insert(0) -= quantity;
        self.money += quote.total;
        self.total_revenue += quote.total;
        self.finance_window.revenue += quote.total;
        *self
            .finance_window
            .revenue_by_resource
            .entry(resource_name.to_string())
            .or_insert(0.0) += quote.total;
        if let Some(window) = self.price_window.get_mut(resource_name) {
            window.volume += quantity;
        }
        quote
    }

    /// Sell surplus inventory according to each auto-sell rule, at most `max_rate` units per second.
    fn tick_auto_sell(&mut self, dt: f64) {
        let rules: Vec<(String, AutoSellRule)> =
            self.auto_sell.iter().map(|(k, v)| (k.clone(), *v)).collect();
        for (name, rule) in rules {
            let available = self.inventory.get(&name).copied().unwrap_or(0);
            let excess = available - rule.reserve;
            let price = self.markets.get(&name).map(|m| m.mid()).unwrap_or(0.0);
            if excess <= 0 || price < rule.min_price || rule.max_rate <= 0.0 {
                // Don't bank selling capacity while waiting, otherwise it would be dumped all at once.
                self.auto_sell_carry.remove(&name);
                continue;
            }
            let carry = self.auto_sell_carry.entry(name.clone()).or_insert(0.0);
            *carry = (*carry + rule.max_rate * dt).min(rule.max_rate.max(1.0));
            let quantity = (carry.floor() as i32).min(excess);
            if quantity <= 0 {
                continue;
            }
            *carry -= quantity as f64;
            self.execute_sell(&name, quantity);
        }
    }

    fn tick_markets(&mut self, dt: f64) {
        for (name, market) in self.markets.iter_mut() {
            market.tick(dt, &mut self.rng);
            if let Some(window) = self.price_window.get_mut(name) {
                window.observe(market.mid());
            }
        }
    }

    fn create_data_from(json_data: &JSONGameData) -> GameData {
        let resources = json_data
            .resources
            .iter()
            .map(|r| (r.name.clone(), r.clone()))
            .collect::<HashMap<_, _>>();
        let processes = json_data
            .processes
            .iter()
            .map(|p| (p.name.clone(), p.clone()))
            .collect::<HashMap<_, _>>();
        let buildings = json_data
            .buildings
            .iter()
            .map(|b| (b.name.clone(), b.clone()))
            .collect::<HashMap<_, _>>();
        
        GameData {
            resources,
            processes,
            buildings,
        }
    }

    fn create_catalog_from(json_data: &JSONGameData, data: &GameData) -> Catalog {
        let production_buildings = json_data.buildings.iter()
            .filter(|&b| b.process_options.iter()
                .any(|p| match data.processes.get(p) {
                    Some(proc) => proc.power_consumption > 0.0,
                    None => false
                })
            )
            .map(|b| b.clone())
            .collect();

        let generation_buildings = json_data.buildings.iter()
            .filter(|&b| b.process_options.iter()
                .any(|p| match data.processes.get(p) {
                    Some(proc) => proc.power_generation > 0.0,
                    None => false
                })
            )
            .map(|b| b.clone())
            .collect();

        let building_entries = json_data.buildings.iter()
            .flat_map(|b| b.process_options.iter().map(move |p| (b.name.clone(), p.clone())))
            .collect::<Vec<_>>();

        Catalog {
            production_buildings,
            generation_buildings,
            building_entries,
        }
    }

    fn create_power_tracker_from(
        sample_length: usize,
        sample_interval: u32
    ) -> VecDeque<PowerDataPoint> {
        (0..sample_length)
            .map(|i| PowerDataPoint {
                timestamp: 0.0 - (((sample_length - 1 - i) as f64) * sample_interval as f64),
                maximum_power_consumption: 0.0,
                maximum_power_production: 0.0,
                current_power_consumption: 0.0,
                current_power_production: 0.0,
            })
            .collect()
    }

    fn consume_inputs(
        inventory: &mut HashMap<String, i32>,
        throughput_data: &mut HashMap<String, ThroughputData>,
        inputs: &[ResourceAmount],
        count: u32,
    ) {
        if count == 0 {
            return;
        }

        for input in inputs {
            let consumed_amount = input.amount * count as i32;
            if consumed_amount <= 0 {
                continue;
            }
            *inventory
                .entry(input.resource.clone())
                .or_insert(0) -= consumed_amount;
            throughput_data
                .entry(input.resource.clone())
                .or_insert_with(ThroughputData::default)
                .consumed -= consumed_amount;
        }
    }

    fn produce_outputs(
        inventory: &mut HashMap<String, i32>,
        throughput_data: &mut HashMap<String, ThroughputData>,
        outputs: &[ResourceAmount],
        count: u32,
    ) {
        for output in outputs {
            let produced_amount = output.amount * count as i32;
            *inventory
                .entry(output.resource.clone())
                .or_insert(0) += produced_amount;
            throughput_data
                .entry(output.resource.clone())
                .or_insert_with(ThroughputData::default)
                .produced += produced_amount;
        }
    }

    /// Loads inputs from the shared inventory into each enabled group's input buffer.
    /// The input priority is determined by the order of declaration in the catalog.
    /// By convention, groups declared earlier in the catalog are in the beginning of the production chain,
    /// and are therefore given higher priority when taking resources from the shared inventory.
    fn tick_resource_allocation(&mut self) {
        for (building_name, process_name) in self.catalog.building_entries.iter() {
            let Some(group) = self.buildings.get_mut(&(building_name.clone(), process_name.clone())) else {
                continue;
            };
            if !group.enabled {
                continue;
            }

            for input in &group.process.inputs {
                let max_buffered = input.amount * group.total_count as i32;
                let buffered = group.input_buffer.get(&input.resource).copied().unwrap_or(0);
                if buffered >= max_buffered {
                    continue; // Buffer already full, skip it.
                }
                let available = self.inventory.get(&input.resource).copied().unwrap_or(0);
                let to_load = (max_buffered - buffered).min(available);
                if to_load > 0 {
                    *group.input_buffer.entry(input.resource.clone()).or_insert(0) += to_load;
                    *self.inventory.entry(input.resource.clone()).or_insert(0) -= to_load;
                }
            }
        }
    }

    /// Allocates power to each building group based on their active count and power requirements.
    /// If a building group is not currently active, its potential power consumption is calculated based on the number of buildings that can start.
    /// Allocated power does not mean that the power actually being consumed; 
    /// If the building has enough input resource to start, power is allocated to it so it is included in the power calculation, and can now start.
    fn tick_power_allocation(&mut self) {
        let mut maximum_power_consumption = 0.0;
        let mut maximum_power_generation = 0.0;
        let mut current_power_consumption = 0.0;
        let mut current_power_generation = 0.0;

        self.buildings
            .values()
            .filter(|group| group.enabled)
            .for_each(|group| {
                let power_consumption = group.process.power_consumption;
                let power_generation = group.process.power_generation;
                let total_count = group.total_count as f64;

                maximum_power_consumption += power_consumption * total_count;
                maximum_power_generation += power_generation * total_count;

                // If the group is currently working, use that
                // Otherwise, use the number of buildings that can start based on available inputs.
                let count = if group.active_count > 0 {
                    group.active_count as f64
                } else {
                    group.count_startable() as f64
                };
                current_power_consumption += power_consumption * count;
                current_power_generation += power_generation * count;
            });

        self.power_data = PowerData {
            maximum_power_consumption: -maximum_power_consumption,
            maximum_power_production: maximum_power_generation,
            current_power_consumption: -current_power_consumption,
            current_power_production: current_power_generation,
        };

        // Power distribution policy: Proportionate distribution
        // Use active count when distributing power to ensure that only currently working buildings receive power.
        // The active count also includes buildings that can start based on available inputs to prevent deadlocks.
        let consumer_power_ratio = if current_power_consumption > 0.0 {
            // If there is power being consumed, calculate the proportion of available power to allocate.
            (current_power_generation / current_power_consumption).clamp(0.0, 1.0)
        } else if current_power_generation > 0.0 {
            // If there is power being generated but no consumption, allocate all available power.
            1.0
        } else {
            // No power is being generated and no power is being consumed, so allocate nothing.
            0.0
        };

        self.buildings
            .values_mut()
            .for_each(|group| {
                // Disabled groups are excluded from the ratio calculation above, so their allocation must be
                // explicitly zeroed here; otherwise they'd keep whatever value they had before being disabled.
                group.process.power_allocated = if group.process.power_consumption > 0.0 {
                    if group.enabled {
                        group.process.power_consumption * consumer_power_ratio
                    } else {
                        0.0
                    }
                } else {
                    if group.enabled {
                        group.process.power_generation
                    } else {
                        0.0
                    }
                };
            });
    }

    /// Tick resource production for all building groups and return whether any state has changed.
    fn tick_resource_production(&mut self, delta_ms: f64) -> bool {
        let mut changed = false;

        self.buildings
            .values_mut()
            .for_each(|group| {
                // Note: |= on purpose, not || because || short-circuits and we want to tick all groups even if one returns true.
                changed |= Self::tick_group(group, &mut self.inventory, &mut self.throughput_data, delta_ms);
            });

        changed
    }

    /// Tick a single building group and return whether its state has changed.
    fn tick_group(
        group: &mut BuildingGroupInstance,
        inventory: &mut HashMap<String, i32>,
        throughput_data: &mut HashMap<String, ThroughputData>,
        delta_ms: f64,
    ) -> bool {
        let consumes_power = group.process.power_consumption > 0.0;
        let is_powered = group.process.power_allocated > 0.0;
        let mut changed = false;

        // If the building group is disabled, or requires power but is not powered, set all buildings to idle
        // and return. Reset the progress of the process.
        if !group.enabled || (consumes_power && !is_powered) {
            if group.active_count > 0 {
                group.active_count = 0;
                group.process.elapsed = 0.0;
                changed = true;
            }
            return changed;
        }

        if group.active_count > 0 {
            let efficiency = if consumes_power {
                group.process.power_allocated / group.process.power_consumption
            } else {
                1.0
            };
            // Increment first before checking to prevent off-by-one errors in cycle completion.
            group.process.elapsed += delta_ms * efficiency * group.cycle_speed_mult;
            if group.process.elapsed < group.process.duration * 1000.0 {
                return true;
            }
            Self::produce_outputs(inventory, throughput_data, &group.process.outputs, group.active_count);
            changed = true; // Outputs have been produced (normally a diff check but we trust that it did change)
            group.active_count = 0; // Reset active count after producing outputs, also allows next block to run
            group.process.elapsed = 0.0; // Reset elapsed time for the next cycle (in case the next block failed to start any new cycles)
        }

        if group.active_count == 0 {
            // Nothing running - idle buildings try to start a new cycle using their buffered inputs
            let starting = group.count_startable();
            if starting > 0 {
                // Consume buffered inputs for the buildings that will start the next cycle.
                Self::consume_inputs(&mut group.input_buffer, throughput_data, &group.process.inputs, starting);
                group.active_count = starting;
                group.process.elapsed = 0.0;
                changed = true;
            }
            // Preserve changed here
            // - if produced outputs in the previous cycle, doesnt matter if new cycles were started (changed = true from production)
            // - if did not produce outputs but tried to start a new cycle and failed due to insufficient resources (changed = false from initialization)
        }

        changed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TICK_MS: f64 = 50.0;

    /// Loads game.json like the browser does: serde-wasm-bindgen accepts `1.0` for integer fields,
    /// serde_json does not, so whole-number floats are normalized first.
    fn load_data() -> JSONGameData {
        fn normalize(value: &mut serde_json::Value) {
            match value {
                serde_json::Value::Number(n) => {
                    if let Some(f) = n.as_f64() {
                        if f.fract() == 0.0 && f.abs() < i64::MAX as f64 {
                            *value = serde_json::Value::from(f as i64);
                        }
                    }
                }
                serde_json::Value::Array(items) => items.iter_mut().for_each(normalize),
                serde_json::Value::Object(map) => map.values_mut().for_each(normalize),
                _ => {}
            }
        }
        let mut value: serde_json::Value =
            serde_json::from_str(include_str!("../data/game.json")).expect("game.json parses");
        normalize(&mut value);
        serde_json::from_value(value).expect("game.json matches JSONGameData")
    }

    fn new_game() -> Game {
        let mut game = Game::new(load_data(), 30, 1000.0, 42.0);
        game.add_money(1e9);
        game
    }

    fn build(game: &mut Game, building: &str, process: &str, count: i32) {
        let built = game.add_building(building, process, count).ok().unwrap();
        assert_eq!(built, count as u32, "{building} / {process}");
    }

    fn sell_all(game: &mut Game, resource: &str) {
        let rule = AutoSellRule { reserve: 0, min_price: 0.0, max_rate: 1000.0 };
        game.set_auto_sell(resource, Some(rule)).ok().unwrap();
    }

    /// Average revenue per second over the second half of a 10 minute run.
    fn revenue_rate(game: &mut Game) -> f64 {
        let ticks = (600_000.0 / TICK_MS) as usize;
        let mut start = 0.0;
        for i in 0..ticks {
            if i == ticks / 2 {
                start = game.total_revenue;
            }
            game.tick(TICK_MS);
        }
        (game.total_revenue - start) / 300.0
    }

    fn raw_strategy(miners: i32) -> f64 {
        let mut game = new_game();
        build(&mut game, "Wind Turbine", "Wind Energy Production", (miners + 7) / 8);
        build(&mut game, "Miner", "Iron Ore Mining", miners);
        sell_all(&mut game, "Iron Ore");
        revenue_rate(&mut game)
    }

    #[test]
    fn deeper_chains_earn_more_per_building() {
        // Twelve production buildings each, with enough power.
        let raw = raw_strategy(12);

        let mut game = new_game();
        build(&mut game, "Wind Turbine", "Wind Energy Production", 3);
        build(&mut game, "Miner", "Iron Ore Mining", 4);
        build(&mut game, "Smelter", "Iron Ore Smelting", 8);
        sell_all(&mut game, "Iron Ingot");
        let ingot = revenue_rate(&mut game);

        let mut game = new_game();
        build(&mut game, "Wind Turbine", "Wind Energy Production", 4);
        build(&mut game, "Miner", "Iron Ore Mining", 1);
        build(&mut game, "Smelter", "Iron Ore Smelting", 2);
        build(&mut game, "Assembler", "Magnet Production", 2);
        build(&mut game, "Miner", "Copper Ore Mining", 1);
        build(&mut game, "Smelter", "Copper Ore Smelting", 1);
        build(&mut game, "Assembler", "Copper Wire Production", 1);
        build(&mut game, "Fabricator", "Electromagnet Production", 4);
        sell_all(&mut game, "Electromagnet");
        let electromagnet = revenue_rate(&mut game);

        println!("$/s with 12 buildings: ore {raw:.2}, ingot {ingot:.2}, electromagnet {electromagnet:.2}");
        assert!(raw < ingot, "ore {raw} should earn less than ingot {ingot}");
        assert!(ingot < electromagnet, "ingot {ingot} should earn less than electromagnet {electromagnet}");
    }

    #[test]
    fn raw_market_saturates() {
        let twenty = raw_strategy(20);
        let forty = raw_strategy(40);
        println!("Iron Ore $/s: 20 miners {twenty:.2}, 40 miners {forty:.2}");
        assert!(forty < twenty, "dumping 40/s ({forty}) should earn less than 20/s ({twenty})");
    }

    #[test]
    fn building_cost_escalates_and_refunds() {
        let mut game = Game::new(load_data(), 30, 1000.0, 1.0);
        assert_eq!(game.money(), STARTING_MONEY);
        // $100 buys 7 miners at $10 * 1.08^n (10 + 10.8 + ... = 89.2), not 8 (106.4).
        assert_eq!(game.add_building("Miner", "Iron Ore Mining", 100).ok().unwrap(), 7);
        let spent = STARTING_MONEY - game.money();
        assert!((spent - Game::copies_cost(10.0, 0, 7)).abs() < 1e-9);
        // Removing one refunds half of the last copy's price.
        let before = game.money();
        game.add_building("Miner", "Iron Ore Mining", -1).ok().unwrap();
        assert!((game.money() - before - 0.5 * 10.0 * 1.08f64.powi(6)).abs() < 1e-9);
    }
}
