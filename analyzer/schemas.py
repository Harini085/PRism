from pydantic import BaseModel, Field, ConfigDict
from typing import Optional

class ChangedFile(BaseModel):
    model_config = ConfigDict(extra="ignore")
    filename: str = Field(min_length=1, max_length=400)
    status: str = "modified"
    additions: int = Field(default=0, ge=0)
    deletions: int = Field(default=0, ge=0)
    patch: Optional[str] = Field(default=None, max_length=160_000)
    source: Optional[str] = Field(default=None, max_length=180_000)

class AnalysisRequest(BaseModel):
    files: list[ChangedFile] = Field(max_length=30)
    additions: int = Field(ge=0)
    deletions: int = Field(ge=0)
    changedFiles: int = Field(ge=0)
    testFilesChanged: Optional[bool] = None
    metadataComplete: bool = True
