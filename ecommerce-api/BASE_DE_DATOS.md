## Base de datos

Diagrama entidad-relación de los modelos de Django (se renderiza solo en GitHub/GitLab).
Todas las tablas heredan `created_at` y `updated_at` de `TimeStampedModel` (no se repiten abajo).

```mermaid
erDiagram
    USER ||--o| CUSTOMER_PROFILE : "perfil de cliente"
    USER ||--o| COURIER_PROFILE : "perfil de transportista"
    CUSTOMER_PROFILE ||--o{ ADDRESS : "direcciones"

    CATEGORY |o--o{ CATEGORY : "subcategorías"
    CATEGORY ||--o{ PRODUCT : "contiene"
    PRODUCT ||--|{ PRODUCT_VARIANT : "variantes"
    PRODUCT ||--o{ PRODUCT_IMAGE : "imágenes"
    PRODUCT_VARIANT |o--o{ PRODUCT_IMAGE : "imagen propia"
    PRODUCT_VARIANT ||--o{ STOCK_MOVEMENT : "historial de inventario"
    USER |o--o{ STOCK_MOVEMENT : "registrado por"

    USER ||--o| CART : "carrito"
    CART ||--o{ CART_ITEM : "artículos"
    PRODUCT_VARIANT ||--o{ CART_ITEM : "se agrega"

    USER ||--o{ ORDER : "compra"
    ORDER ||--|{ ORDER_ITEM : "artículos"
    PRODUCT_VARIANT ||--o{ ORDER_ITEM : "se vende"
    ORDER ||--o{ ORDER_STATUS_HISTORY : "historial de estados"
    USER |o--o{ ORDER_STATUS_HISTORY : "cambiado por"

    USER ||--o| PAYMENT_CUSTOMER : "cliente en Stripe"
    USER ||--o{ SAVED_CARD : "tarjetas guardadas"
    USER ||--o{ PAYMENT : "paga"
    ORDER ||--o{ PAYMENT : "intentos de pago"
    SAVED_CARD |o--o{ PAYMENT : "tarjeta usada"
    PAYMENT ||--o{ REFUND : "reembolsos"
    USER |o--o{ REFUND : "hecho por"

    USER {
        int id PK
        string email UK
        string first_name
        string last_name
        string phone
        bool is_active
        bool is_staff
    }
    CUSTOMER_PROFILE {
        int id PK
        int user_id FK
        date birth_date
        bool accepts_marketing
        int credit_days "0 sin crédito, 15, 30 o 60"
        string approval_status "pending, approved o rejected (alta B2B)"
        string rejection_reason
        string business_name "razón social"
        string tax_id "RFC"
        string establishment_type
        datetime submitted_at
        datetime reviewed_at
        datetime email_verified_at "se llena con el enlace del correo de aprobación"
    }
    ADDRESS {
        int id PK
        int customer_id FK
        string label
        string street
        string neighborhood
        string city
        string state
        string postal_code
        decimal latitude
        decimal longitude
        bool is_default
        bool is_active
    }
    COURIER_PROFILE {
        int id PK
        int user_id FK
        string vehicle_type
        string vehicle_plate
        string zone
        string status
        decimal last_latitude
        decimal last_longitude
    }

    CATEGORY {
        int id PK
        int parent_id FK
        string name
        string slug UK
        int order
        bool is_active
    }
    PRODUCT {
        int id PK
        int category_id FK
        string name
        string slug UK
        string brand
        json specs
        json option_names
        bool is_active
        bool is_featured
    }
    PRODUCT_VARIANT {
        int id PK
        int product_id FK
        string sku UK
        string barcode
        string description
        decimal vat_rate
        decimal max_public_price
        int units_per_case
        json options
        decimal price
        decimal compare_at_price
        bool track_inventory
        int stock
        bool is_active
    }
    PRODUCT_IMAGE {
        int id PK
        int product_id FK
        int variant_id FK
        string image
        string alt_text
        int order
    }
    STOCK_MOVEMENT {
        int id PK
        int variant_id FK
        int created_by_id FK
        int quantity
        string reason
        int stock_after
        string note
    }

    CART {
        int id PK
        int user_id FK
    }
    CART_ITEM {
        int id PK
        int cart_id FK
        int variant_id FK
        int quantity
    }
    ORDER {
        int id PK
        string number UK
        int customer_id FK
        string status
        string fulfillment
        string payment_method
        string payment_status
        json shipping_address
        decimal subtotal
        decimal shipping_cost
        decimal total
        datetime paid_at
        int credit_days "solo pedidos a crédito"
        date credit_due_date
        string credit_settled_via "transfer, cash u other"
    }
    ORDER_ITEM {
        int id PK
        int order_id FK
        int variant_id FK
        string product_name
        string variant_label
        string sku
        decimal unit_price
        int quantity
        decimal line_total
    }
    ORDER_STATUS_HISTORY {
        int id PK
        int order_id FK
        int changed_by_id FK
        string from_status
        string to_status
        string note
    }

    PAYMENT_CUSTOMER {
        int id PK
        int user_id FK
        string stripe_customer_id UK
    }
    SAVED_CARD {
        int id PK
        int user_id FK
        string stripe_payment_method_id UK
        string brand
        string last4
        int exp_month
        int exp_year
        bool is_default
        bool is_active
    }
    PAYMENT {
        int id PK
        int order_id FK
        int user_id FK
        int saved_card_id FK
        string stripe_payment_intent_id UK
        decimal amount
        string currency
        string status
        decimal refunded_amount
        datetime paid_at
    }
    REFUND {
        int id PK
        int payment_id FK
        int created_by_id FK
        string stripe_refund_id UK
        decimal amount
        string reason
        string status
    }
    STRIPE_EVENT {
        int id PK
        string event_id UK
        string type
        string object_id
        datetime processed_at
    }

    CONFIGURACION_TIENDA {
        int id PK "siempre 1"
        string name
        string primary_color
        string secondary_color
        string font_family
        string currency
        decimal shipping_flat_rate
        bool enable_reviews
        bool enable_coupons
        bool maintenance_mode
    }
    BANNER {
        int id PK
        string title
        string image
        string link_url
        int order
        bool is_active
        datetime starts_at
        datetime ends_at
    }
```

**Notas**

- `CONFIGURACION_TIENDA`, `BANNER` y `STRIPE_EVENT` no se relacionan con otras tablas (la configuración es una sola fila por tienda).
- `ORDER_ITEM` y `ORDER.shipping_address` guardan una **copia** de precios, nombres y dirección; el pedido no cambia aunque el producto se edite.
- `PRODUCT_VARIANT.stock` solo cambia mediante `STOCK_MOVEMENT` (historial inmutable).
- Para que `ORDER.customer_id` y los `user_id` se lean claros: todos apuntan a `USER`.
