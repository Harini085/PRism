from pydantic import BaseModel, Field, ConfigDict, model_validator
from typing import Optional, Literal

class ChangedFile(BaseModel):
    model_config = ConfigDict(extra="ignore")
    filename: str = Field(min_length=1, max_length=400)
    status: str = "modified"
    additions: int = Field(default=0, ge=0)
    deletions: int = Field(default=0, ge=0)
    patch: Optional[str] = Field(default=None, max_length=160_000)
    source: Optional[str] = Field(default=None, max_length=180_000)

class AnalysisRequest(BaseModel):
    analysisMode: Literal["pr", "branch"] = "pr"
    files: list[ChangedFile] = Field(max_length=30)
    additions: Optional[int] = Field(default=None, ge=0)
    deletions: Optional[int] = Field(default=None, ge=0)
    changedFiles: Optional[int] = Field(default=None, ge=0)
    testFilesChanged: Optional[bool] = None
    metadataComplete: bool = True
    branchFileCount: Optional[int] = Field(default=None, ge=0)
    branchEligibleFiles: Optional[int] = Field(default=None, ge=0)
    branchExcludedFiles: Optional[int] = Field(default=None, ge=0)

    @model_validator(mode="after")
    def check_mode(self):
        if self.analysisMode == "pr":
            if any(v is None for v in (self.additions, self.deletions, self.changedFiles)):
                raise ValueError("PR analysis requires change counts.")
        else:
            if any(v is None for v in (self.branchFileCount, self.branchEligibleFiles, self.branchExcludedFiles)):
                raise ValueError("Branch analysis requires discovered file counts.")
            if self.branchFileCount != self.branchEligibleFiles + self.branchExcludedFiles:
                raise ValueError("Invalid branch file counts.")
            if len(self.files) > min(12, self.branchEligibleFiles):
                raise ValueError("Invalid branch source count.")
            if sum(len((f.source or "").encode("utf-8")) for f in self.files) > 600_000:
                raise ValueError("Branch source exceeds scan budget.")
            if any(v is not None for v in (self.additions, self.deletions, self.changedFiles, self.testFilesChanged)):
                raise ValueError("Branch snapshots do not have PR change metrics.")
        return self
