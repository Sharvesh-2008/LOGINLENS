from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
import logging
import numpy as np

from .config import settings
from .features import validate_features, get_feature_names
from .predict import predictor

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="LoginLens ML Service",
    description="Isolation Forest anomaly detection for authentication events",
    version="1.0.0",
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request/Response models
class PredictRequest(BaseModel):
    features: Dict[str, Any] = Field(..., description="Feature dictionary")

class PredictResponse(BaseModel):
    anomaly_score: float
    is_anomaly: bool
    model_version: str

class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_path: str

class ModelInfoResponse(BaseModel):
    model_type: str
    n_estimators: int
    contamination: float
    threshold: float
    feature_names: List[str]
    model_version: str

@app.on_event("startup")
async def startup_event():
    """Load model on startup."""
    if settings.ml_enabled:
        try:
            predictor.load()
            logger.info("ML model loaded successfully")
        except Exception as e:
            logger.warning(f"Could not load model: {e}")

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint."""
    model_loaded = predictor._loaded
    return HealthResponse(
        status="healthy" if model_loaded else "degraded",
        model_loaded=model_loaded,
        model_path=settings.model_path,
    )

@app.get("/model-info", response_model=ModelInfoResponse)
async def model_info():
    """Get model metadata."""
    if not predictor._loaded:
        raise HTTPException(status_code=503, detail="Model not loaded")
    return ModelInfoResponse(**predictor.get_model_info())

@app.post("/predict", response_model=PredictResponse)
async def predict(request: PredictRequest):
    """Predict anomaly for given features."""
    if not predictor._loaded:
        raise HTTPException(status_code=503, detail="Model not loaded")
    
    if not settings.ml_enabled:
        raise HTTPException(status_code=503, detail="ML service disabled")
    
    try:
        # Validate features
        features_array = validate_features(request.features)
        
        # Predict
        result = predictor.predict(features_array)
        return PredictResponse(**result)
    
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Prediction error: {e}")
        raise HTTPException(status_code=500, detail="Prediction failed")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.ml_service_host,
        port=settings.ml_service_port,
        reload=True,
    )