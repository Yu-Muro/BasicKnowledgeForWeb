-- 旧Workerは大文字小文字を区別してメールを保存する。既存の重複は公開前にここで失敗させ、
-- 段階移行中に旧Workerが大文字小文字違いの重複を登録することも拒否する。
CREATE UNIQUE INDEX "users_email_lower_idx" ON "users" (lower("email"));
