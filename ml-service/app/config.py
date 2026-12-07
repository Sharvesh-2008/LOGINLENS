from pydantic_settings import BaseSettings
from typing import Optional
import os

class Settings(BaseSettings):
    ml_enabled: bool = True
    ml_service_host: str = "0.0.0.0"
    ml_service_port: int = 8000
    model_path: str = "./models/isolation_forest.joblib"
    metrics_path: str = "./models/metrics.json"
    training_data_path: str = "./datasets/training_data.csv"
    contamination: float = 0.05
    n_estimators: int = 200
    max_samples: str = "auto"
    random_state: int = 42

    class Config:
        env_file = ".env"
        case_sensitive = False

settings = Settings()