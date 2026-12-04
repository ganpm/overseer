//! Per-resource market simulation.
//!
//! Each resource trades in its own market. The model has two pieces of state:
//! - `overhang` (S): excess units the player has pushed into the market (negative after buying).
//!   The world consumes it exponentially with time constant `recovery` (tau).
//! - `fair` (F): the drifting fundamental price, a mean-reverting log random walk around `base_price`.
//!
//! The mid price is `F * exp(-S / L)` where `L = demand * recovery` is the market depth.
//! Selling steadily at `r` units/s settles at `S = r * tau`, so revenue is `r * F * exp(-r / demand)`,
//! which peaks at `r = demand` ("the sweet spot"). Trades are priced with the exact integral of the
//! price curve, so quotes match execution and no per-unit loop is needed.

use serde::{Deserialize, Serialize};
use tsify::Tsify;

/// Fair price reverts toward the base price at this rate (per second).
const FAIR_REVERSION_RATE: f64 = 1.0 / 60.0;

/// Buying can push the price to at most this multiple of the fair price.
const MAX_SQUEEZE_MULT: f64 = 3.0;

/// Static market parameters, loaded from the game data.
#[derive(Tsify, Serialize, Deserialize, Clone, Debug)]
#[tsify(into_wasm_abi, from_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct MarketConfig {
    /// Short ticker symbol shown in the market UI.
    pub symbol: String,
    /// Long-run fair price per unit.
    pub base_price: f64,
    /// Units per second the world absorbs; selling at this rate maximizes revenue.
    pub demand: f64,
    /// Time constant in seconds for the overhang to decay.
    pub recovery: f64,
    /// Volatility of the fair price per sqrt(second), in log terms.
    pub volatility: f64,
    /// Full bid/ask spread as a fraction of the price (0.02 = 2%).
    pub spread: f64,
}

/// Result of pricing a trade without executing it.
#[derive(Tsify, Serialize, Deserialize, Clone, Copy, Debug, Default)]
#[tsify(into_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct TradeQuote {
    /// Total money received (sell) or paid (buy).
    pub total: f64,
    /// Average price per unit including spread.
    pub avg_price: f64,
    /// Mid price before the trade.
    pub price_before: f64,
    /// Mid price right after the trade.
    pub price_after: f64,
    /// Relative difference between the average price and the pre-trade mid price.
    pub slippage: f64,
}

/// Player-configured rule for automatically selling surplus inventory.
#[derive(Tsify, Serialize, Deserialize, Clone, Copy, Debug)]
#[tsify(into_wasm_abi, from_wasm_abi)]
#[serde(rename_all = "camelCase")]
pub struct AutoSellRule {
    /// Units to always keep in inventory.
    pub reserve: i32,
    /// Do not sell while the mid price is below this value.
    pub min_price: f64,
    /// Maximum units sold per second.
    pub max_rate: f64,
}

#[derive(Clone, Debug)]
pub struct Market {
    pub config: MarketConfig,
    pub overhang: f64,
    pub fair: f64,
}

impl Market {
    pub fn new(config: MarketConfig) -> Market {
        let fair = config.base_price;
        Market { config, overhang: 0.0, fair }
    }

    /// Market depth in units: how many units move the price by a factor of e.
    pub fn depth(&self) -> f64 {
        (self.config.demand * self.config.recovery).max(1e-9)
    }

    pub fn mid(&self) -> f64 {
        self.fair * (-self.overhang / self.depth()).exp()
    }

    /// Advance the market by `dt` seconds.
    pub fn tick(&mut self, dt: f64, rng: &mut Rng) {
        if dt <= 0.0 {
            return;
        }
        let tau = self.config.recovery.max(1e-9);
        self.overhang *= (-dt / tau).exp();

        let base = self.config.base_price.max(1e-9).ln();
        let mut log_fair = self.fair.max(1e-9).ln();
        log_fair += FAIR_REVERSION_RATE * (base - log_fair) * dt;
        log_fair += self.config.volatility * dt.sqrt() * rng.normal();
        self.fair = log_fair.exp();
    }

    /// Price a sale of `qty` units without executing it.
    pub fn quote_sell(&self, qty: i32) -> TradeQuote {
        let q = qty.max(0) as f64;
        let l = self.depth();
        let before = self.mid();
        let gross = self.fair * l * (-self.overhang / l).exp() * (1.0 - (-q / l).exp());
        let total = gross * (1.0 - self.config.spread / 2.0);
        let after = self.fair * (-(self.overhang + q) / l).exp();
        Self::make_quote(total, q, before, after)
    }

    /// Price a purchase of `qty` units without executing it.
    pub fn quote_buy(&self, qty: i32) -> TradeQuote {
        let q = qty.max(0) as f64;
        let l = self.depth();
        let before = self.mid();
        let gross = self.fair * l * (-self.overhang / l).exp() * ((q / l).exp() - 1.0);
        let total = gross * (1.0 + self.config.spread / 2.0);
        let after = self.fair * (-(self.overhang - q) / l).exp();
        Self::make_quote(total, q, before, after)
    }

    /// The largest purchase quantity whose cost does not exceed `budget`.
    pub fn max_affordable_buy(&self, budget: f64) -> i32 {
        if budget <= 0.0 {
            return 0;
        }
        let l = self.depth();
        let unit = self.fair * l * (-self.overhang / l).exp() * (1.0 + self.config.spread / 2.0);
        // Solve unit * (exp(q/L) - 1) = budget.
        let q = l * (budget / unit + 1.0).ln();
        let mut q = q.floor().clamp(0.0, i32::MAX as f64) as i32;
        // Guard against floating point rounding at the boundary.
        while q > 0 && self.quote_buy(q).total > budget {
            q -= 1;
        }
        q
    }

    /// Apply a sale of `qty` units to the market state.
    pub fn apply_sell(&mut self, qty: i32) {
        self.overhang += qty.max(0) as f64;
    }

    /// Apply a purchase of `qty` units to the market state.
    pub fn apply_buy(&mut self, qty: i32) {
        let min_overhang = -self.depth() * MAX_SQUEEZE_MULT.ln();
        self.overhang = (self.overhang - qty.max(0) as f64).max(min_overhang);
    }

    /// Fraction of the sweet-spot demand currently being pushed into the market.
    /// 1.0 means the overhang equals what steady selling at `demand` units/s would produce.
    pub fn saturation(&self) -> f64 {
        self.overhang / self.depth()
    }

    fn make_quote(total: f64, q: f64, before: f64, after: f64) -> TradeQuote {
        let avg_price = if q > 0.0 { total / q } else { before };
        let slippage = if before > 0.0 { avg_price / before - 1.0 } else { 0.0 };
        TradeQuote { total, avg_price, price_before: before, price_after: after, slippage }
    }
}

/// Small deterministic PRNG (xorshift64*) with a Box-Muller normal sampler.
#[derive(Clone, Debug)]
pub struct Rng {
    state: u64,
    spare: Option<f64>,
}

impl Rng {
    pub fn new(seed: u64) -> Rng {
        // Avoid the all-zero state, which xorshift cannot leave.
        let state = if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed };
        Rng { state, spare: None }
    }

    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.state = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    /// Uniform in (0, 1].
    pub fn uniform(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64 + 1.0) / (1u64 << 53) as f64
    }

    /// Standard normal sample.
    pub fn normal(&mut self) -> f64 {
        if let Some(z) = self.spare.take() {
            return z;
        }
        let u1 = self.uniform();
        let u2 = self.uniform();
        let r = (-2.0 * u1.ln()).sqrt();
        let theta = 2.0 * std::f64::consts::PI * u2;
        self.spare = Some(r * theta.sin());
        r * theta.cos()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> MarketConfig {
        MarketConfig {
            symbol: "TEST".into(),
            base_price: 10.0,
            demand: 4.0,
            recovery: 30.0,
            volatility: 0.0,
            spread: 0.06,
        }
    }

    #[test]
    fn quote_matches_execution() {
        let mut market = Market::new(config());
        let first = market.quote_sell(50);
        let second = market.quote_sell(70);
        // Selling 50 then 20 must earn the same as selling 70 at once.
        market.apply_sell(50);
        let rest = market.quote_sell(20);
        assert!((first.total + rest.total - second.total).abs() < 1e-9);
        assert!((first.price_after - market.mid()).abs() < 1e-9);
    }

    #[test]
    fn round_trip_always_loses_money() {
        for qty in [1, 10, 100, 1000] {
            let mut market = Market::new(config());
            let cost = market.quote_buy(qty).total;
            market.apply_buy(qty);
            let proceeds = market.quote_sell(qty).total;
            assert!(proceeds < cost, "qty {qty}: bought {cost}, sold {proceeds}");

            let mut market = Market::new(config());
            let proceeds = market.quote_sell(qty).total;
            market.apply_sell(qty);
            let cost = market.quote_buy(qty).total;
            assert!(proceeds < cost, "qty {qty}: sold {proceeds}, bought back {cost}");
        }
    }

    #[test]
    fn overhang_halves_in_tau_ln2() {
        let mut market = Market::new(config());
        let mut rng = Rng::new(1);
        market.apply_sell(100);
        let half_life = market.config.recovery * std::f64::consts::LN_2;
        let steps = 1000;
        for _ in 0..steps {
            market.tick(half_life / steps as f64, &mut rng);
        }
        assert!((market.overhang - 50.0).abs() < 1e-6);
    }

    #[test]
    fn steady_selling_peaks_at_demand() {
        let demand = config().demand;
        let revenue_at = |rate: f64| {
            let mut market = Market::new(config());
            let mut rng = Rng::new(7);
            let dt = 0.05;
            let mut carry = 0.0;
            let mut revenue = 0.0;
            let warmup = 600.0;
            let measure = 600.0;
            let mut t = 0.0;
            while t < warmup + measure {
                market.tick(dt, &mut rng);
                carry += rate * dt;
                let qty = carry.floor() as i32;
                carry -= qty as f64;
                let quote = market.quote_sell(qty);
                market.apply_sell(qty);
                if t >= warmup {
                    revenue += quote.total;
                }
                t += dt;
            }
            revenue / measure
        };

        let rates: Vec<f64> = (1..=12).map(|i| demand * 0.25 * i as f64).collect();
        let revenues: Vec<f64> = rates.iter().map(|&r| revenue_at(r)).collect();
        let best = rates[revenues
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.partial_cmp(b.1).unwrap())
            .unwrap()
            .0];
        assert!((best - demand).abs() <= demand * 0.25, "best rate {best}, revenues {revenues:?}");
    }

    #[test]
    fn max_affordable_buy_respects_budget() {
        let market = Market::new(config());
        let qty = market.max_affordable_buy(500.0);
        assert!(qty > 0);
        assert!(market.quote_buy(qty).total <= 500.0);
        assert!(market.quote_buy(qty + 1).total > 500.0);
    }

    #[test]
    fn buy_squeeze_is_capped() {
        let mut market = Market::new(config());
        market.apply_buy(1_000_000);
        assert!(market.mid() <= market.fair * MAX_SQUEEZE_MULT + 1e-9);
    }
}
