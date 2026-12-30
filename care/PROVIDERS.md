# MercAI Customer Care provider adapters

The server-only module implements ten read-only lookups and six outbound channels. The interface works without a merchant connection and reports missing setup. The fixtures use synthetic data. No production lookups, financial transactions or outbound messages were made in the tests.

## Configuration and access

Give the module one server-selected tenant's flat configuration object at a time. Store values in managed runtime secrets, with separate credentials for each tenant. Credentials must never be available to browser code. The application must check the operator's role, ticket and tenant before each operation.

- `listProviders(config)` reports names, descriptions, field names and whether the required configuration is present and well formed. It does not authenticate to a provider or confirm connectivity.
- `await lookup(config, name, reference)` returns `{number, status, tracking, carrier, provider}`. It confirms the upstream record's reference, when available. A reference alone cannot establish that an order belongs to the customer. Before sharing details, independently verify ownership through a linked order or appropriate staff review. Limit arbitrary lookups to authorized staff.
- `await sendReply(config, name, recipient, text)` returns `{id}` on provider acceptance. The host application must take the recipient from an authenticated, verified inbound conversation and require an authorized staff member to initiate the reply. Browser form fields cannot establish recipient identity or consent. Never expose this helper as an open relay.

The credentials are provided by the merchant's authorized provider accounts. Use the least access the provider supports. Supply active access tokens via the host's secret manager. OAuth registration, token exchange and refresh, automatic synchronization, inbound event delivery, and webhook verification belong to the surrounding application or an authorized integration service. This module does not implement them. Provider approvals, rate limits, permission scopes, messaging windows, number registration and usage charges may apply.

## Lookup fields

| Provider | Server configuration | Reference and scope |
| --- | --- | --- |
| [Shopify](https://shopify.dev/docs/api/admin-graphql/2026-04/objects/Order) | `SHOPIFY_STORE` and `SHOPIFY_TOKEN` | Use only the shop subdomain prefix and an Admin API token with order read permission. Enter the numeric internal order ID. The query returns display name, fulfillment state and the first available tracking record across up to ten fulfillments. |
| [Stripe](https://docs.stripe.com/api/payment_intents/retrieve) | `STRIPE_KEY` | Restricted server key for reading PaymentIntents. Enter a PaymentIntent ID beginning with `pi_`. Its payment state alone does not establish refund or delivery state. |
| [PayPal](https://developer.paypal.com/api/orders/v2) | `PAYPAL_TOKEN` | Live access token and PayPal Checkout order ID. Only the checkout state is returned. |
| [Amazon](https://github.com/amzn/selling-partner-api-models/blob/main/models/orders-api-model/orders_2026-01-01.json) | `AMAZON_TOKEN` | North American Selling Partner API access token with access to Orders. Enter the Amazon order ID. Uses fulfillment and package data. |
| [Walmart](https://developer.walmart.com/us-marketplace/reference/getanorder) | `WALMART_TOKEN` | US marketplace Orders read access. Enter the purchase order ID. Status can include several distinct line states. |
| [Etsy](https://developers.etsy.com/documentation/essentials/authentication/) | `ETSY_SHOP_ID`, `ETSY_API_KEY`, `ETSY_TOKEN` | Numeric shop ID, keystring and shared secret joined by a colon, and an OAuth token with receipt access. Enter the numeric receipt ID. |
| [USPS](https://developers.usps.com/trackingv3r2) | `USPS_TOKEN` | Active USPS tracking access token. Enter one tracking number for Tracking 3.2. |
| [UPS](https://github.com/UPS-API/api-documentation/blob/main/Tracking.yaml) | `UPS_TOKEN` | UPS tracking OAuth token and one parcel tracking number. |
| [FedEx](https://developer.fedex.com/api/en-us/catalog/track/v1/docs.html) | `FEDEX_TOKEN` | Tracking access token and one tracking number. Multiple matching records require manual verification. |
| [DHL](https://developer.dhl.com/api-reference/shipment-tracking) | `DHL_API_KEY` | Unified Shipment Tracking API key and tracking number. Ambiguous shipments are rejected. |

For split orders a tracking number represents one shipment. Check other shipments directly with the provider before drawing conclusions for the full order. The adapters do not capture funds, approve refunds, adjust orders, change addresses or return raw customer profiles.

## Outbound channels

The exact name in the first column selects the adapter. For every channel, validate a recent inbound message, permissions, consent and any opt-out before dispatch. Reserve a unique outgoing event in durable storage before making the request. If an attempt times out, check provider activity before retrying. The adapter never retries automatically. Acceptance does not prove delivery.

| Channel | Server configuration | Destination and limitations |
| --- | --- | --- |
| [Email](https://resend.com/docs/api-reference/emails/send-email) | `RESEND_API_KEY`, `EMAIL_FROM` | Verified sender address and a single verified recipient. Plain text and a fixed support subject. |
| [SMS](https://www.twilio.com/docs/messaging/api/message-resource) | `TWILIO_SID`, `TWILIO_TOKEN`, `SMS_FROM` | Twilio account SID, auth token and SMS-enabled E.164 sender. Use one verified E.164 recipient. |
| [WhatsApp](https://www.twilio.com/docs/messaging/api/message-resource) | `TWILIO_SID`, `TWILIO_TOKEN`, `WHATSAPP_FROM` | Twilio approved WhatsApp sender and recipient in E.164 form. The adapter adds channel prefixes. Only free-form replies in an active permitted conversation are supported. |
| [Instagram](https://www.postman.com/meta/instagram/) | `IG_USER_ID`, `IG_TOKEN`, `META_VERSION` | Instagram professional account ID, Instagram Login token and approved Graph API version such as `v24.0`. Use the sender's Instagram-scoped ID. |
| [Messenger](https://www.postman.com/meta/messenger-platform-api/) | `FB_PAGE_ID`, `FB_TOKEN`, `META_VERSION` | Page ID, Page access token and approved Graph API version. Use the Page-scoped sender ID. |
| [Phone](https://www.twilio.com/docs/voice/api/call-resource) | `TWILIO_SID`, `TWILIO_TOKEN`, `PHONE_FROM` | Twilio voice-enabled E.164 sender. Only use for an explicitly requested, consented callback. A synthesized voice reads a staff-approved message. Exclude sensitive information since voicemail may answer. No recording or two-way voice agent. |

## Verification

Run `node --test providers.test.mjs` next to `providers.mjs` with Node 22 or newer. Tests replace fetch before exercising all sixteen adapters and simulate provider failures, bad destinations, rejected requests, mismatched records, configuration isolation and protected output fields.

Before enabling a provider, verify credentials and access with a merchant-controlled test record. Check the returned ID and state against the provider's console. For outbound channels, test only with an opted-in account you control, verify acceptance and delivery separately, and exercise duplicate-event handling in the host application. Recheck provider versions and permissions before rollout.
