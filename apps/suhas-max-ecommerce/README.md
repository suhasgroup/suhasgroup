# SUHAS E-COM — Independent E-Commerce service

SUHAS E-COM is a separately branded E-Commerce service with its own storefront, seller/admin experience, functions and data. It is maintained independently from SUHAS NET and SUHAS AI.

It may be accessed from the SUHAS GROUP ecosystem, but it is not rebranded as SUHAS GROUP and its service identity remains SUHAS E-COM.

## Existing functionality
- Public product catalogue and category browsing
- Guest checkout and order placement
- Seller registration, login and Seller Centre
- Admin login and product/order management
- Supabase-backed product, order and seller data
- Existing payment and delivery workflows

## Data and compatibility
- Preserve the existing Supabase project, tables, policies, auth storage key and current data.
- Preserve the existing application route: `/apps/suhas-max-ecommerce/`.
- The legacy directory name is a technical path and is intentionally not renamed to avoid breaking links or data.

## Android
SUHAS E-COM is intended to have its own Native Android application and package. Do not change the existing storefront layout, styling, controls or behaviour as part of the app separation.
