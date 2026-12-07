import pandas as pd
import numpy as np
from typing import List, Dict, Any
import logging

logger = logging.getLogger(__name__)

FEATURE_COLUMNS = [
    "failed_login_count",
    "success_after_failures",
    "device_unfamiliar",
    "unusual_hour",
    "location_unfamiliar",
    "login_frequency_1h",
    "time_since_previous_login_minutes",
    "user_history_count",
    "login_result_success",
]

LABEL_COLUMN = "label"

def load_training_data(path: str) -> pd.DataFrame:
    """Load and validate training data."""
    df = pd.read_csv(path)
    logger.info(f"Loaded training data: {df.shape}")
    
    # Validate columns
    missing_cols = set(FEATURE_COLUMNS + [LABEL_COLUMN]) - set(df.columns)
    if missing_cols:
        raise ValueError(f"Missing columns in training data: {missing_cols}")
    
    return df

def prepare_features(df: pd.DataFrame) -> np.ndarray:
    """Extract feature matrix from dataframe."""
    return df[FEATURE_COLUMNS].values.astype(np.float32)

def prepare_labels(df: pd.DataFrame) -> np.ndarray:
    """Extract labels from dataframe."""
    return df[LABEL_COLUMN].values.astype(np.int32)

def validate_features(features: Dict[str, Any]) -> np.ndarray:
    """Validate and convert input features to array."""
    missing = set(FEATURE_COLUMNS) - set(features.keys())
    if missing:
        raise ValueError(f"Missing features: {missing}")
    
    arr = np.array([[features[col] for col in FEATURE_COLUMNS]], dtype=np.float32)
    return arr

def get_feature_names() -> List[str]:
    """Return feature column names in order."""
    return FEATURE_COLUMNS.copy()