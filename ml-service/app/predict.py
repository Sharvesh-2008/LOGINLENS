import numpy as np
import joblib
import logging
from pathlib import Path
from typing import Dict, Any, Optional

from .config import settings

logger = logging.getLogger(__name__)

class Predictor:
    def __init__(self):
        self.model = None
        self.threshold = None
        self.feature_names = None
        self._loaded = False
    
    def load(self):
        """Load model from disk."""
        if self._loaded:
            return
        
        model_path = Path(settings.model_path)
        if not model_path.exists():
            raise FileNotFoundError(f"Model not found at {model_path}")
        
        model_data = joblib.load(model_path)
        self.model = model_data["model"]
        self.threshold = model_data["threshold"]
        self.feature_names = model_data["feature_names"]
        self._loaded = True
        logger.info(f"Model loaded from {model_path}")
    
    def predict(self, features: np.ndarray) -> Dict[str, Any]:
        """Make prediction on features."""
        if not self._loaded:
            self.load()
        
        # Get anomaly score
        scores = self.model.decision_function(features)
        anomaly_scores = -scores  # Higher = more anomalous
        
        # Predict
        is_anomaly = (anomaly_scores >= self.threshold).astype(int)
        
        return {
            "anomaly_score": float(anomaly_scores[0]),
            "is_anomaly": bool(is_anomaly[0]),
            "model_version": "isolation_forest_v1",
        }
    
    def get_model_info(self) -> Dict[str, Any]:
        """Get model metadata."""
        if not self._loaded:
            self.load()
        
        return {
            "model_type": "IsolationForest",
            "n_estimators": self.model.n_estimators,
            "contamination": self.model.contamination,
            "threshold": float(self.threshold),
            "feature_names": self.feature_names,
            "model_version": "isolation_forest_v1",
        }

# Global predictor instance
predictor = Predictor()