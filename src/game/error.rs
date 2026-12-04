use thiserror::Error;

#[derive(Error, Debug)]
pub enum GameError {
    #[error("Building '{building_name}' not found.")]
    BuildingNotFound {
        building_name: String,
    },
    #[error("Process '{process_name}' is not compatible with building '{building_name}'.")]
    IncompatibleProcess {
        process_name: String,
        building_name: String,
    },
    #[error("Process '{process_name}' not found.")]
    ProcessNotFound {
        process_name: String,
    },
    #[error("Not enough money: {required:.2} required, {available:.2} available.")]
    InsufficientFunds {
        required: f64,
        available: f64,
    },
    #[error("Not enough {resource_name}: {requested} requested, {available} available.")]
    InsufficientResources {
        resource_name: String,
        requested: i32,
        available: i32,
    },
    #[error("No market exists for '{resource_name}'.")]
    UnknownMarket {
        resource_name: String,
    },
}
