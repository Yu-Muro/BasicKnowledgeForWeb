-- 旧Workerの停止後にだけ適用する（deployment-phase.json）。旧Workerは完全一致で
-- メールを照合するため、公開前に小文字化すると移行中の大文字混在ログインが失敗する。
UPDATE "users" SET "email" = lower("email") WHERE "email" <> lower("email");
