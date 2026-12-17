# 会期・アクセスコードAPIの補足

契約の正本は [openapi.yaml](openapi.yaml)の `AccessCodes`です。[API案内](README.md)へ戻る。

| 操作 | operationId |
|---|---|
| アクセスコード確認 | `verifyAccessCode` |
| 管理用一覧 / 作成 | `getAccessCodes` / `createAccessCode` |
| 会期詳細 / 削除 | `getAccessCode` / `deleteAccessCode` |
| スタッフ向け会期一覧 | `getEvents` |

確認APIは有効期間内のcodeを受け付け、JWTのexpをvalidToに設定します。access_token CookieはHttpOnly・Secure・SameSite=Laxで、Max-Age/Expiresのないsession Cookieです。

会期詳細はaccess_tokenのevent_id・x-event-id・パスIDの一致、または管理者・部署スタッフのDBセッションで閲覧します。会期トークンで別会期を指定すると403です。DBセッションでは会期ヘッダーを省略でき、管理者以外にはid/eventNameだけを返します。`GET /api/events`も管理者・部署スタッフ向けで、アクセスコードを含まない会期一覧を返します。

管理用一覧・作成・削除はadmin専用です。validToはvalidFromより後、一覧はvalidFrom降順。削除が参照制約等で失敗した場合は現行実装では500です。

実装: `accessCodeRoutes.ts`、`accessCodeController.ts`、`accessCodeValidator.ts`、`use-cases/access-code/`。
