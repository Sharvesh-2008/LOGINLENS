import pandas as pd
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    precision_score, recall_score, f1_score, 
    accuracy_score, roc_auc_score, average_precision_score,
    confusion_matrix, classification_report
)
import joblib
import json
import logging
from pathlib import Path
from typing import Dict, Any, Optional

from .config import settings
from .features import load_training_data, prepare_features, prepare_labels, get_feature_names

logger = logging.getLogger(__name__)

class ModelTrainer:
    def __init__(self):
        self.model: Optional[IsolationForest] = None
        self.feature_names = get_feature_names()
        self.threshold: float = 0.0
        
    def train(self, data_path: Optional[str] = None) -> Dict[str, Any]:
        """Train the Isolation Forest model."""
        path = data_path or settings.training_data_path
        logger.info(f"Loading training data from {path}")
        
        df = load_training_data(path)
        X = prepare_features(df)
        y = prepare_labels(df)
        
        logger.info(f"Training data shape: {X.shape}, Labels distribution: {np.bincount(y)}")
        
        # Split for evaluation (time-aware would be better for production)
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.2, random_state=settings.random_state, stratify=y
        )
        
        # Train only on normal (label=0) data for Isolation Forest
        X_normal = X_train[y_train == 0]
        logger.info(f"Training on {len(X_normal)} normal samples")
        
        self.model = IsolationForest(
            n_estimators=settings.n_estimators,
            max_samples=settings.max_samples,
            contamination=settings.contamination,
            random_state=settings.random_state,
            n_jobs=-1,
        )
        
        self.model.fit(X_normal)
        
        # Get anomaly scores on test set
        # Isolation Forest: lower score = more anomalous
        # decision_function returns anomaly score (higher = more normal)
        scores = self.model.decision_function(X_test)
        # Convert to anomaly score (higher = more anomalous)
        anomaly_scores = -scores
        
        # Determine threshold from training normal data
        train_scores = self.model.decision_function(X_normal)
        self.threshold = -np.percentile(train_scores, settings.contamination * 100)
        logger.info(f"Anomaly threshold: {self.threshold:.4f}")
        
        # Predict on test set
        y_pred = (anomaly_scores >= self.threshold).astype(int)
        
        # Evaluate
        metrics = self._evaluate(y_test, y_pred, anomaly_scores)
        
        # Save model and metrics
        self.save_model()
        self.save_metrics(metrics)
        
        logger.info(f"Training complete. Metrics: {metrics}")
        return metrics
    
    def _evaluate(self, y_true: np.ndarray, y_pred: np.ndarray, scores: np.ndarray) -> Dict[str, Any]:
        """Compute evaluation metrics."""
        metrics = {
            "precision": float(precision_score(y_true, y_pred, zero_division=0)),
            "recall": float(recall_score(y_true, y_pred, zero_division=0)),
            "f1": float(f1_score(y_true, y_pred, zero_division=0)),
            "accuracy": float(accuracy_score(y_true, y_pred)),
            "false_positive_rate": float(
                confusion_matrix(y_true, y_pred)[0, 1] / 
                (confusion_matrix(y_true, y_pred)[0, 1] + confusion_matrix(y_true, y_pred)[0, 0])
                if confusion_matrix(y_true, y_pred).shape == (2, 2) else 0
            ),
            "threshold": float(self.threshold),
            "roc_auc": float(roc_auc_score(y_true, -scores)) if len(np.unique(y_true)) > 1 else 0.0,
            "pr_auc": float(average_precision_score(y_true, -scores)) if len(np.unique(y_true)) > 1 else 0.0,
            "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(),
            "n_samples": int(len(y_true)),
            "n_anomalies": int(np.sum(y_true)),
            "n_predicted_anomalies": int(np.sum(y_pred)),
        }
        return metrics
    
    def save_model(self):
        """Save model to disk."""
        model_path = Path(settings.model_path)
        model_path.parent.mkdir(parents=True, exist_ok=True)
        
        model_data = {
            "model": self.model,
            "threshold": self.threshold,
            "feature_names": self.feature_names,
            "contamination": settings.contamination,
            "n_estimators": settings.n_estimators,
            "random_state": settings.random_state,
        }
        joblib.dump(model_data, model_path)
        logger.info(f"Model saved to {model_path}")
    
    def save_metrics(self, metrics: Dict[str, Any]):
        """Save metrics to disk."""
        metrics_path = Path(settings.metrics_path)
        metrics_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(metrics_path, "w") as f:
            json.dump(metrics, f, indent=2)
        logger.info(f"Metrics saved to {metrics_path}")

def load_model() -> tuple:
    """Load model from disk."""
    model_path = Path(settings.model_path)
    if not model_path.exists():
        raise FileNotFoundError(f"Model not found at {model_path}. Run training first.")
    
    model_data = joblib.load(model_path)
    return model_data["model"], model_data["threshold"], model_data["feature_names"]

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    trainer = ModelTrainer()
    metrics = trainer.train()
    print(json.dumps(metrics, indent=2))