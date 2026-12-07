from pydantic import Field, PostgresDsn, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Corporate portal"

    database_url: PostgresDsn | None = None
    db_host: str = "localhost"
    db_port: int = 5432
    db_user: str = "portal"
    db_password: SecretStr = SecretStr("")
    db_name: str = "portal"
    secret_key: SecretStr = Field(min_length=32)
    access_token_expire_minutes: int = Field(default=60, ge=1, le=1440)
    demo_mode: bool = False


settings = Settings()
