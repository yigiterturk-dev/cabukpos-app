// db/schema.ts
import { sql } from "drizzle-orm";
import type { Buyer, ChannelModes } from "../lib/core/fiscal";
import { DEFAULT_MODES } from "../lib/core/fiscal";
import type { RemovedLine } from "../lib/core/cart";
import type { OkcSaleData } from "../lib/core/okc";
import { pgTable, pgEnum, uuid, text, integer, boolean, timestamp, jsonb, uniqueIndex, index, bigserial, check, date, primaryKey, customType } from "drizzle-orm/pg-core";

/** Ürün fotoğrafı baytları (bytea). Katalog sorguları bu kolonu seçmez; yalnız fotoğraf rotası okur. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType() { return "bytea"; } });

export const vertical = pgEnum("vertical", ["restoran", "market"]);
export const userRole = pgEnum("user_role", ["sahip", "mudur"]);
export const staffRole = pgEnum("staff_role", ["kasiyer", "mudur", "garson", "kurye"]);
export const deviceRole = pgEnum("device_role", ["kasa", "garson", "mutfak", "kurye"]);
export const payMethod = pgEnum("pay_method", ["nakit", "kart", "yemek_karti", "online", "hediye_karti", "veresiye"]);
export const saleChannel = pgEnum("sale_channel", ["kasa", "masa", "paket", "platform"]);
export const saleStatus = pgEnum("sale_status", ["kapandi", "iptal", "iade"]);
export const productKind = pgEnum("product_kind", ["adet", "tartili"]);
export const stockKind = pgEnum("stock_kind", ["satis", "iade", "alis", "sayim", "fire", "recete", "uretim", "transfer"]);
export const stockCountStatus = pgEnum("stock_count_status", ["acik", "kapandi"]);
export const stockUnit = pgEnum("stock_unit", ["adet", "kg", "lt"]);
export const purchaseStatus = pgEnum("purchase_status", ["kayitli", "iptal"]);
export const fiscalDocStatus = pgEnum("fiscal_doc_status", ["pending", "issued", "error", "cancelled", "cancel_rejected"]);
// #19: e-Fatura zarfı — VKN'li alıcıya kesilen belgeler entegratör zarfıyla GİB'e gider, alıcı kabul/red cevabı verir.
export const fiscalEnvelopeStatus = pgEnum("fiscal_envelope_status", ["hazir", "gonderildi", "iletildi", "kabul", "red"]);
export const supplierPayMethod = pgEnum("supplier_pay_method", ["nakit", "havale", "kart"]);
export const growthCampaignStatus = pgEnum("growth_campaign_status", ["taslak", "arsiv"]);
export const growthCampaignEventType = pgEnum("growth_campaign_event_type", ["sent", "delivered", "converted", "opt_out", "failed"]);
export const storeKind = pgEnum("store_kind", ["sube", "depo"]);

const ts = (n: string) => timestamp(n, { withTimezone: true });
const tenantRef = () => uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" });

// — Kimlik tabloları (RLS yok; yalnız lib/auth erişir) —
export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  vertical: vertical("vertical").notNull(),
  currency: text("currency").notNull().default("TRY"), // #16: TRY|USD|EUR|GBP (isCurrency); rapor/panelde formatMoney bunu kullanır
  taxId: text("tax_id"), // M8: e-Arşiv satıcı bilgisi
  taxOffice: text("tax_office"),
  address: text("address"),
  trialEndsAt: ts("trial_ends_at").notNull().default(sql`now() + interval '14 days'`), // M9b: mevcut işletmeler yayından 14 gün
  paidUntil: ts("paid_until"),
  cardToken: text("card_token"), // #11: saklanan kart jetonu (AES-256-GCM şifreli, card-vault)
  cardMark: text("card_mark"), // ör. "Visa •••• 4242" — ham kart verisi ASLA tutulmaz
  billingRemindedEnd: ts("billing_reminded_end"), // hatırlatma gönderilen bitiş (aynı bitişe bir kez)
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("sahip"),
  // Şube müdürü: doluysa hesap yalnız bu şubeye kilitli. null = sahip ya da zincir merkezi (HQ).
  storeId: uuid("store_id").references(() => stores.id, { onDelete: "restrict" }),
  active: boolean("active").notNull().default(true),
  tokenVersion: integer("token_version").notNull().default(0),
  emailVerifiedAt: ts("email_verified_at"), // e-posta doğrulama zamanı
  totpSecret: text("totp_secret"), // 2FA TOTP anahtarı
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const devices = pgTable("devices", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  receiptPrefix: text("receipt_prefix").notNull(),
  nextReceiptNo: integer("next_receipt_no").notNull().default(1),
  tokenHash: text("token_hash").unique(),
  prevTokenHash: text("prev_token_hash"), // #8: jeton rotasyonu — önceki jeton yeni yazılana dek geçerli
  tokenRotatedAt: ts("token_rotated_at"),
  pairingCode: text("pairing_code").unique(),
  pairingExpiresAt: ts("pairing_expires_at"),
  pairedAt: ts("paired_at"),
  revokedAt: ts("revoked_at"),
  lastSeenAt: ts("last_seen_at"),
  role: deviceRole("role").notNull().default("kasa"), // M5: restoran salonunda garson tableti / mutfak ekranı
  stations: uuid("stations").array().notNull().default([]), // mutfak ekranı filtresi; boş = tümü
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("devices_prefix_uq").on(t.tenantId, t.receiptPrefix)]);

/** Yerel ajan (kasadaki PC): yazıcı, çekmece, terazi. RLS dışı kimlik tablosu (devices gibi); her sorguda tenantId koşulu. */
export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").unique(),
  pairingCode: text("pairing_code").unique(),
  pairingExpiresAt: ts("pairing_expires_at"),
  pairedAt: ts("paired_at"),
  revokedAt: ts("revoked_at"),
  hubKeyEnc: text("hub_key_enc"), // kasa biletlerini imzalar; AUTH_SECRET'tan türetilen anahtarla AES-GCM
  config: jsonb("config").notNull().$type<import("@/lib/agent/config").AgentConfig>(),
  lanIp: text("lan_ip"),
  port: integer("port"),
  httpsPort: integer("https_port"),
  certExpiresAt: ts("cert_expires_at"),
  version: text("version"),
  status: jsonb("status").$type<{ printers: { id: string; ok: boolean | null; error: string | null }[]; failed: number; scale: boolean }>(),
  lastSeenAt: ts("last_seen_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("agents_store_idx").on(t.storeId)]);

/** Deneme sayacı (e-posta, IP, cihaz başına kayan pencere); RLS dışı. */
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  n: integer("n").notNull().default(0),
  since: ts("since").notNull().defaultNow(),
});

/** #9: yönetici oturumları (cz_session JWT'sinin hash'i); listeleme + cihaz bazlı düşme. RLS dışı kimlik tablosu (users gibi); her sorguda userId koşulu. */
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tenantId: tenantRef(),
  tokenHash: text("token_hash").notNull().unique(), // cz_session değerinin sha256'sı
  ua: text("ua"), // user-agent özeti (200)
  ip: text("ip"), // x-forwarded-for ilk aday (45)
  createdAt: ts("created_at").notNull().defaultNow(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  revokedAt: ts("revoked_at"),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

// — İş tabloları (RLS: tenant_id = app.tenant_id) —
export const stores = pgTable("stores", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  kind: storeKind("kind").notNull().default("sube"), // depo: satış yapmaz; HQ alışı ve şubelere dağıtımın kaynağı
  royaltyBps: integer("royalty_bps"), // franchise ciro payı, baz puan: 500 = %5
  monthlyFee: integer("monthly_fee"), // franchise sabit aylık bedel (kuruş)

  address: text("address"),
  whatsapp: text("whatsapp"), // müşteri sipariş hattı (yalnız rakam, ülke kodlu ya da 0'lı)
  googleReviewUrl: text("google_review_url"), // QR menü/ödeme sonrası "Bizi değerlendir" bağlantısı
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const staff = pgTable("staff", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  role: staffRole("role").notNull().default("kasiyer"),
  pinHash: text("pin_hash").notNull(),
  permissions: jsonb("permissions").$type<import("../lib/core/staff-permissions").StaffPermissions>(),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Work roster and staff tasks; independent from financial register shifts. */
/** Günlük personel görevleri: açılış kontrolü, temizlik, sayım. due_date günü kasada işaretlenir. */
export const staffTasks = pgTable("staff_tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  note: text("note"),
  dueDate: date("due_date").notNull(),
  assignedStaffId: uuid("assigned_staff_id").references(() => staff.id, { onDelete: "set null" }),
  doneAt: ts("done_at"),
  doneBy: uuid("done_by").references(() => staff.id, { onDelete: "set null" }),
  createdBy: uuid("created_by").references(() => staff.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("staff_tasks_store_idx").on(t.tenantId, t.storeId, t.dueDate)]);

export const staffPlans = pgTable("staff_plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  staffId: uuid("staff_id").notNull().references(() => staff.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  startsAt: ts("starts_at").notNull(),
  endsAt: ts("ends_at").notNull(),
  breakMinutes: integer("break_minutes").notNull().default(0),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("planlandi"),
  revision: integer("revision").notNull().default(1),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, t => [
  index("staff_plans_store_at_idx").on(t.tenantId, t.storeId, t.startsAt),
  index("staff_plans_staff_at_idx").on(t.tenantId, t.staffId, t.startsAt),
  check("staff_plans_kind", sql`${t.kind} in ('vardiya','gorev')`),
  check("staff_plans_status", sql`${t.status} in ('planlandi','suruyor','tamamlandi','iptal')`),
  check("staff_plans_period", sql`${t.endsAt} > ${t.startsAt} and ${t.endsAt} - ${t.startsAt} <= case when ${t.kind} = 'vardiya' then interval '24 hours' else interval '31 days' end`),
  check("staff_plans_break", sql`${t.breakMinutes} between 0 and 720 and ${t.breakMinutes} * interval '1 minute' < ${t.endsAt} - ${t.startsAt} and (${t.kind} = 'vardiya' or ${t.breakMinutes} = 0)`),
  check("staff_plans_text", sql`length(${t.title}) between 2 and 120 and length(${t.note}) <= 1000 and ${t.revision} > 0`),
]);

/** Lot allocations label a subset of aggregate physical stock. */
export const stockLots = pgTable("stock_lots", {
 id: uuid("id").primaryKey().defaultRandom(), tenantId: tenantRef(), storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
 productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }), code: text("code").notNull(), expiresOn: date("expires_on"), purchaseId: uuid("purchase_id").references(() => purchases.id, { onDelete: "set null" }),
 remaining: integer("remaining").notNull().default(0), createdAt: ts("created_at").notNull().defaultNow(),
}, t => [check("stock_lots_remaining",sql`${t.remaining} >= 0`)]);
export const stockLotEvents = pgTable("stock_lot_events", {
 id: uuid("id").primaryKey().defaultRandom(), tenantId: tenantRef(), lotId: uuid("lot_id").notNull().references(() => stockLots.id, { onDelete: "cascade" }),
 movementId: uuid("movement_id").references(() => stockMovements.id, { onDelete: "cascade" }), qtyMilli: integer("qty_milli").notNull(), actor: text("actor").notNull(), at: ts("at").notNull().defaultNow(), note: text("note").notNull(),
});
export const procurementOrders = pgTable("procurement_orders", {
 id:uuid("id").primaryKey(),tenantId:tenantRef(),storeId:uuid("store_id").notNull().references(()=>stores.id,{onDelete:"cascade"}),supplierId:uuid("supplier_id").notNull().references(()=>suppliers.id),
 status:text("status").notNull().default("siparis"),lines:jsonb("lines").notNull().$type<{productId:string;qtyMilli:number;unitCost:number;lotCode:string;expiresOn:string|null}[]>(),
 note:text("note").notNull(),createdBy:text("created_by").notNull(),createdAt:ts("created_at").notNull().defaultNow(),receivedAt:ts("received_at"),purchaseId:uuid("purchase_id").references(()=>purchases.id),
});
export const procurementReceipts = pgTable("procurement_receipts", {
 id:uuid("id").primaryKey(),tenantId:tenantRef(),storeId:uuid("store_id").notNull().references(()=>stores.id,{onDelete:"cascade"}),
 orderId:uuid("order_id").notNull().references(()=>procurementOrders.id,{onDelete:"cascade"}),purchaseId:uuid("purchase_id").notNull().references(()=>purchases.id),
 lines:jsonb("lines").notNull().$type<{productId:string;qtyMilli:number;lotCode:string;expiresOn:string|null}[]>(),
 note:text("note").notNull(),createdBy:text("created_by").notNull(),createdAt:ts("created_at").notNull().defaultNow(),
},t=>[index("procurement_receipts_order_idx").on(t.tenantId,t.orderId)]);

export const platformSettlements = pgTable("platform_settlements", {
  id: uuid("id").primaryKey().defaultRandom(), tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(), fromDay: date("from_day").notNull(), toDay: date("to_day").notNull(),
  commissionBps: integer("commission_bps").notNull(), commissionBase: text("commission_base").notNull(),
  courierCost: integer("courier_cost").notNull(), adjustment: integer("adjustment").notNull(), actual: integer("actual").notNull(),
  gross: integer("gross").notNull(), online: integer("online").notNull(), expected: integer("expected").notNull(),
  fingerprint: text("fingerprint").notNull(), note: text("note").notNull(), createdBy: text("created_by").notNull(), createdAt: ts("created_at").notNull().defaultNow(), voidedAt: ts("voided_at"),
});

export const attendance = pgTable("attendance", {
  id: uuid("id").primaryKey().defaultRandom(), tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  staffId: uuid("staff_id").notNull().references(() => staff.id, { onDelete: "cascade" }),
  startsAt: ts("starts_at").notNull().defaultNow(), endsAt: ts("ends_at"),
  recordedBy: text("recorded_by").notNull(), endedBy: text("ended_by"),
}, t => [uniqueIndex("attendance_open_staff").on(t.tenantId, t.staffId).where(sql`${t.endsAt} is null`), check("attendance_period", sql`${t.endsAt} is null or ${t.endsAt} >= ${t.startsAt}`)]);

export const courierLocations = pgTable("courier_locations", {
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  staffId: uuid("staff_id").notNull().references(() => staff.id, { onDelete: "cascade" }),
  deviceId: uuid("device_id").notNull().references(() => devices.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id").notNull(),
  active: boolean("active").notNull().default(false),
  latitudeE6: integer("latitude_e6").notNull(),
  longitudeE6: integer("longitude_e6").notNull(),
  accuracy: integer("accuracy").notNull(),
  observedAt: ts("observed_at").notNull(),
}, t => [primaryKey({ columns: [t.tenantId, t.storeId, t.staffId] }), check("courier_latitude_range", sql`${t.latitudeE6} between -90000000 and 90000000`), check("courier_longitude_range", sql`${t.longitudeE6} between -180000000 and 180000000`), check("courier_accuracy_range", sql`${t.accuracy} between 0 and 100000`)]);

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
  stationId: uuid("station_id").references(() => stations.id, { onDelete: "set null" }), // M5: mutfak istasyonu
});

export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  description: text("description"), // QR menü açıklaması (yalnız menüde görünür)
  price: integer("price").notNull(), // tartılıda kg fiyatı
  vatRate: integer("vat_rate").notNull(),
  barcodes: text("barcodes").array().notNull().default([]),
  kind: productKind("kind").notNull().default("adet"),
  plu: text("plu"), // terazi etiketi ürün kodu (5 hane), yalnız tartılı
  trackStock: boolean("track_stock").notNull().default(false),
  quick: boolean("quick").notNull().default(false), // market kasası hızlı tuşu
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  priceChangedAt: ts("price_changed_at").notNull().defaultNow(),
  labelPrintedAt: ts("label_printed_at"),
  stationId: uuid("station_id").references(() => stations.id, { onDelete: "set null" }), // kategoriyi ezer
  sellable: boolean("sellable").notNull().default(true), // M7: false = hammadde / ara ürün, kasa kataloğuna inmez
  unit: stockUnit("unit").notNull().default("adet"), // stok birimi; satılan üründe kind'den türer (tartılı → kg)
  cost: integer("cost"), // kuruş / 1 birim (son alış ya da üretim)
  costAt: ts("cost_at"),
  minStock: integer("min_stock"), // qtyMilli, kritik sınır
  yieldMilli: integer("yield_milli"), // ara ürün: bir parti
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("products_tenant_idx").on(t.tenantId), uniqueIndex("products_plu_uq").on(t.tenantId, t.plu)]);

/** Ürün başına tek QR menü fotoğrafı. Ayrı tablo: katalog eşitlemesi megabayt taşımaz. */
export const productImages = pgTable("product_images", {
  tenantId: tenantRef(),
  productId: uuid("product_id").primaryKey().references(() => products.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [index("product_images_tenant_idx").on(t.tenantId)]);

/** Şube bazlı ürün görünürlüğü. Satır yoksa kiracı varsayılanı geçerli; active=false → yalnız bu şubede gizli (86). */
export const storeProductSettings = pgTable("store_product_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  active: boolean("active").notNull().default(true),
  minStock: integer("min_stock"), // şube bazlı kritik stok eşiği (qtyMilli); null = products.min_stock varsayılanı
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("store_product_settings_uq").on(t.storeId, t.productId)]);

/** Cari (veresiye) defteri: satışta borç, tahsilatta alacak. Bakiye = borç − tahsilat. */
export const customerLedger = pgTable("customer_ledger", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
  kind: text("kind").notNull(), // borc | tahsilat
  amount: integer("amount").notNull(),
  note: text("note"),
  createdBy: uuid("created_by").references(() => staff.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("customer_ledger_customer_idx").on(t.tenantId, t.customerId, t.createdAt), check("customer_ledger_kind_ck", sql`${t.kind} in ('borc','tahsilat')`), check("customer_ledger_amount_ck", sql`${t.amount} > 0`)]);

/** Müşteri memnuniyeti: sipariş sonrası ekrandan 1–5 yıldız + isteğe bağlı not. */
export const feedback = pgTable("feedback", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  note: text("note"),
  source: text("source").notNull().default("menu"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("feedback_tenant_idx").on(t.tenantId, t.createdAt), check("feedback_rating_ck", sql`${t.rating} between 1 and 5`)]);

export const shifts = pgTable("shifts", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id),
  deviceId: uuid("device_id").notNull().references(() => devices.id),
  openedBy: uuid("opened_by").notNull().references(() => staff.id),
  openedAt: ts("opened_at").notNull().defaultNow(),
  openingCash: integer("opening_cash").notNull(),
  closedBy: uuid("closed_by").references(() => staff.id),
  closedAt: ts("closed_at"),
  countedCash: integer("counted_cash"),
  expectedCash: integer("expected_cash"),
}, (t) => [index("shifts_device_idx").on(t.deviceId, t.closedAt)]);

export const sales = pgTable("sales", {
  id: uuid("id").primaryKey(), // istemci üretir (idempotent)
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id),
  deviceId: uuid("device_id").notNull().references(() => devices.id),
  shiftId: uuid("shift_id").notNull().references(() => shifts.id),
  staffId: uuid("staff_id").notNull().references(() => staff.id),
  receiptNo: text("receipt_no").notNull(),
  channel: saleChannel("channel").notNull().default("kasa"),
  status: saleStatus("status").notNull().default("kapandi"),
  total: integer("total").notNull(),
  discount: integer("discount").notNull().default(0), // #33: satış düzeyi indirim (kupon + puan harcama); toplamdan düşülmüş
  tip: integer("tip").notNull().default(0), // #49: bahşiş — toplamın içinde müşteri öder, personele kalır
  change: integer("change").notNull().default(0),
  vat: jsonb("vat").notNull().$type<{ rate: number; gross: number; net: number; vat: number }[]>(),
  refundOf: uuid("refund_of"), // iade: asıl satış (FK yok; asıl satış henüz eşitlenmemiş olabilir)
  approvedBy: uuid("approved_by").references(() => staff.id), // iadeyi onaylayan müdür
  tabId: uuid("tab_id"), // M5: masa adisyonundan ödenen parça
  tableId: uuid("table_id"),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }), // #33: sadakat/kupon müşterisi
  review: text("review"), // eşitlemede kabul edildi ama incelenmeli (fiyat farkı, silinmiş ürün, fiş no çakışması…)
  okc: jsonb("okc").$type<OkcSaleData>(), // #18: mali fiş künyesi — ÖKC kapalıysa/kesilemediyse null
  createdAt: ts("created_at").notNull().defaultNow(), // satış anı (cihaz saati)
  syncedAt: ts("synced_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("sales_receipt_uq").on(t.deviceId, t.receiptNo), index("sales_shift_idx").on(t.shiftId), index("sales_at_idx").on(t.tenantId, t.storeId, t.createdAt)]);

export const saleLines = pgTable("sale_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  saleId: uuid("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
  productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  unitPrice: integer("unit_price").notNull(),
  vatRate: integer("vat_rate").notNull(),
  qtyMilli: integer("qty_milli").notNull(),
  total: integer("total").notNull(),
  options: jsonb("options").$type<{ id: string; name: string; delta: number }[]>(),
  note: text("note"),
  discount: integer("discount").notNull().default(0), // ikram + adisyon indirimi payı
  cost: integer("cost"), // M7: eşitleme anında donan satır maliyeti (pozitif); null = maliyet eksik
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  saleId: uuid("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
  method: payMethod("method").notNull(),
  amount: integer("amount").notNull(),
});

/** Stok = son sayım (mutlak qty) + sonraki hareketler (işaretli qty). lib/core/stock.ts */
export const stockMovements = pgTable("stock_movements", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  kind: stockKind("kind").notNull(),
  qtyMilli: integer("qty_milli").notNull(),
  at: ts("at").notNull().defaultNow(),
  saleId: uuid("sale_id").references(() => sales.id, { onDelete: "cascade" }),
  actor: text("actor").notNull(),
  note: text("note"),
  purchaseId: uuid("purchase_id").references(() => purchases.id, { onDelete: "cascade" }),
  productionId: uuid("production_id").references(() => productions.id, { onDelete: "cascade" }),
  transferId: uuid("transfer_id"), // şubeler arası transfer (FK yok: tablo bu tanımdan sonra geliyor, satırlar silinmez)
}, (t) => [index("stock_product_idx").on(t.productId, t.at)]);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  actor: text("actor").notNull(), // "user:<id>" | "staff:<id>"
  action: text("action").notNull(),
  detail: jsonb("detail"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

// — M5 Restoran salon —
export const areas = pgTable("areas", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const tables = pgTable("tables", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  areaId: uuid("area_id").notNull().references(() => areas.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  seats: integer("seats").notNull().default(4),
}, (t) => [index("tables_area_idx").on(t.areaId)]);

// Garson çağrısı: QR menüden gelir, kasada/salonda görünür. Çözülmemiş çağrı masa başına tektir.
export const tableCalls = pgTable("table_calls", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  tableId: uuid("table_id").notNull().references(() => tables.id, { onDelete: "cascade" }),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolvedBy: text("resolved_by"),
}, (t) => [
  index("table_calls_open_idx").on(t.tenantId, t.storeId, t.resolvedAt),
  uniqueIndex("table_calls_open_uq").on(t.storeId, t.tableId).where(sql`${t.resolvedAt} is null`),
]);

// Bulut mutfak: marka = tek mutfağın vitrini. Menü, markanın ürün seçkisidir; mutfak/istasyon/stock fiziksel şubede kalır.
export const brands = pgTable("brands", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug").notNull(), // QR adresi: /menu/[store]?marka=slug
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("brands_slug_uq").on(t.tenantId, t.slug)]);

export const brandProducts = pgTable("brand_products", {
  brandId: uuid("brand_id").notNull().references(() => brands.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.brandId, t.productId] })]);

export const optionGroups = pgTable("option_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  min: integer("min").notNull().default(0),
  max: integer("max").notNull().default(1),
  sort: integer("sort").notNull().default(0),
});

export const options = pgTable("options", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  groupId: uuid("group_id").notNull().references(() => optionGroups.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  delta: integer("delta").notNull().default(0), // kuruş, eksi olabilir
  sort: integer("sort").notNull().default(0),
}, (t) => [index("options_group_idx").on(t.groupId)]);

export const productOptionGroups = pgTable("product_option_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  groupId: uuid("group_id").notNull().references(() => optionGroups.id, { onDelete: "cascade" }),
  sort: integer("sort").notNull().default(0),
}, (t) => [uniqueIndex("product_option_groups_uq").on(t.productId, t.groupId)]);

export const stations = pgTable("stations", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  printer: text("printer"), // ajandaki yazıcı kimliği; boş = yalnız mutfak ekranı
  sort: integer("sort").notNull().default(0),
});

/** Ürün kataloğu kiracı genelidir; mutfak yönlendirmesi ise şubeye göre değişir. */
export const categoryStationRoutes = pgTable("category_station_routes", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").notNull().references(() => categories.id, { onDelete: "cascade" }),
  stationId: uuid("station_id").references(() => stations.id, { onDelete: "set null" }),
}, (t) => [uniqueIndex("category_station_routes_store_category_uq").on(t.storeId, t.categoryId)]);

export const productStationRoutes = pgTable("product_station_routes", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  stationId: uuid("station_id").references(() => stations.id, { onDelete: "set null" }),
}, (t) => [uniqueIndex("product_station_routes_store_product_uq").on(t.storeId, t.productId)]);

/** Adisyon olayları: tek kaynak, yalnız eklenir. lib/core/tab.ts katlar. seq = sunucu sırası (akış imleci). */
export const tabEvents = pgTable("tab_events", {
  id: uuid("id").primaryKey(), // istemci üretir (idempotent); ödeme olayında satış kimliği
  seq: bigserial("seq", { mode: "number" }).notNull().unique(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  tabId: uuid("tab_id").notNull(),
  tableId: uuid("table_id"), // M6: paket/platform adisyonu masasız
  deviceId: uuid("device_id").references(() => devices.id), // M6: webhook (sunucu) olayında boş
  staffId: uuid("staff_id").references(() => staff.id),
  approvedBy: uuid("approved_by").references(() => staff.id),
  at: ts("at").notNull(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  review: text("review"),
  syncedAt: ts("synced_at").notNull().defaultNow(),
}, (t) => [
  index("tab_events_store_seq_idx").on(t.storeId, t.seq), index("tab_events_tab_idx").on(t.tabId),
  // M6: aynı platform siparişi (webhook tekrarı) ikinci kez yazılmaz
  uniqueIndex("tab_events_platform_order_v2_uq").on(t.storeId, sql`coalesce(${t.payload}->'source'->>'platform', '')`, sql`(${t.payload}->'source'->>'externalId')`).where(sql`${t.type} = 'order' and ${t.payload}->'source'->>'externalId' is not null`),
]);

// — M6: paket servis —
export const deliveryZones = pgTable("delivery_zones", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  fee: integer("fee").notNull().default(0), // kuruş
  minOrder: integer("min_order").notNull().default(0),
  perKm: integer("per_km"), // #52: kuruş/km; null = sabit ücret
  startMin: integer("start_min"), // #52: servis penceresi (dakika); null = sınırsız; endMin <= startMin = gece yarısı aşımı
  endMin: integer("end_min"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

/** #50 fiyat listesi / happy hour: ürün fiyatını zaman + şube penceresinde ezer. days boş = her gün; endMin < startMin = gece yarısını aşar. storeId null = tüm şubeler. */
export const priceLists = pgTable("price_lists", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("fiyat"), // fiyat (ürün başı fiyat) | yuzde (kapsama yüzde indirim)
  percent: integer("percent"), // yuzde: 1-100
  categoryIds: jsonb("category_ids").$type<string[]>(), // yuzde kapsamı; null/boş = tüm ürünler
  days: integer("days").array().notNull().default([]), // JS getDay: 0 pazar … 6 cumartesi
  startMin: integer("start_min").notNull(), // gece yarısından dakika
  endMin: integer("end_min").notNull(),
  storeId: uuid("store_id").references(() => stores.id, { onDelete: "cascade" }),
  sort: integer("sort").notNull().default(0), // küçük önce kazanır
  active: boolean("active").notNull().default(true),
});

export const priceListItems = pgTable("price_list_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  listId: uuid("list_id").notNull().references(() => priceLists.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  price: integer("price").notNull(), // kuruş
}, (t) => [uniqueIndex("price_list_items_uq").on(t.listId, t.productId)]);

/** #51 sayım oturumu: açılışta stok anlık görüntüsü, satır satır sayılan değer, kapanışta sapma onayıyla sayım hareketi (mutlak). */
export const stockCounts = pgTable("stock_counts", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  status: stockCountStatus("status").notNull().default("acik"),
  openedBy: text("opened_by").notNull(), // "user:<id>"
  closedBy: text("closed_by"),
  closedAt: ts("closed_at"),
  note: text("note"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const stockCountLines = pgTable("stock_count_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  countId: uuid("count_id").notNull().references(() => stockCounts.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  expectedMilli: integer("expected_milli").notNull(), // açılış anındaki beklenen
  countedMilli: integer("counted_milli"), // null = henüz sayılmadı
}, (t) => [uniqueIndex("stock_count_lines_uq").on(t.countId, t.productId)]);

/** Shipments debit source on dispatch and credit destination on receipt. Legacy rows stay received. */
export const stockTransfers = pgTable("stock_transfers", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  fromStoreId: uuid("from_store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  toStoreId: uuid("to_store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  note: text("note"),
  createdBy: text("created_by").notNull(), // "user:<id>"
  createdAt: ts("created_at").notNull().defaultNow(),
  status: text("status").notNull().default("teslim"),
  receivedAt: ts("received_at"),
  receivedBy: text("received_by"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const stockTransferLines = pgTable("stock_transfer_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  transferId: uuid("transfer_id").notNull().references(() => stockTransfers.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  qtyMilli: integer("qty_milli").notNull(),
}, (t) => [uniqueIndex("stock_transfer_lines_uq").on(t.transferId, t.productId)]);

/** Müşteri defteri: kiracı + normalize telefon benzersiz. Bulut "order" olayından doldurur. */
export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  phone: text("phone").notNull(),
  name: text("name").notNull(),
  note: text("note"),
  marketingConsent: boolean("marketing_consent").notNull().default(false),
  marketingConsentAt: ts("marketing_consent_at"),
  marketingConsentSource: text("marketing_consent_source"),
  lastOrderAt: ts("last_order_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("customers_phone_uq").on(t.tenantId, t.phone),
  index("customers_growth_audience_idx").on(t.tenantId, t.marketingConsent, t.lastOrderAt, t.id),
  index("customers_growth_created_idx").on(t.tenantId, t.createdAt),
]);

/** Büyüme Merkezi: gönderim yapmayan, tenant içi kampanya taslakları. */
export const growthCampaigns = pgTable("growth_campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  segment: text("segment").notNull().default("dormant_30"),
  message: text("message").notNull(),
  channel: text("channel").notNull().default("manual"),
  status: growthCampaignStatus("status").notNull().default("taslak"),
  audienceCount: integer("audience_count").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  approvedAt: ts("approved_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("growth_campaigns_tenant_idx").on(t.tenantId, t.createdAt)]);

/** Sağlayıcıdaki HMAC alıcısını tenant içindeki müşteriye bağlar; dışarıya müşteri kimliği çıkmaz. */
export const growthRecipientRefs = pgTable("growth_recipient_refs", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  recipientRef: text("recipient_ref").notNull(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("growth_recipient_refs_uq").on(t.tenantId, t.recipientRef),
  index("growth_recipient_refs_customer_idx").on(t.tenantId, t.customerId),
]);

/** Büyüme Merkezi ölçüm günlüğü: sağlayıcı olayları ve dönüşümler; iletişim göndermez. */
export const growthCampaignEvents = pgTable("growth_campaign_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  campaignId: uuid("campaign_id").notNull().references(() => growthCampaigns.id, { onDelete: "cascade" }),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
  type: growthCampaignEventType("type").notNull(),
  externalId: text("external_id"),
  recipientRef: text("recipient_ref"),
  amount: integer("amount").notNull().default(0),
  at: ts("at").notNull().defaultNow(),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("growth_campaign_events_campaign_idx").on(t.tenantId, t.campaignId, t.at), uniqueIndex("growth_campaign_events_external_uq").on(t.campaignId, t.externalId)]);

export const customerAddresses = pgTable("customer_addresses", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  label: text("label"),
  address: text("address").notNull(),
  directions: text("directions"),
  zoneId: uuid("zone_id").references(() => deliveryZones.id, { onDelete: "set null" }),
  deleted: boolean("deleted").notNull().default(false),
  lastUsedAt: ts("last_used_at").notNull().defaultNow(),
}, (t) => [index("customer_addresses_customer_idx").on(t.customerId)]);

/** Platform bağlantısı. Webhook kiracıyı bilmeden gelir → RLS dışı kimlik tablosu (devices gibi); her sorguda tenantId koşulu. */
export const platformConnections = pgTable("platform_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(), // mock | yemeksepeti | trendyol …
  credentials: text("credentials"), // şifreli; sahte platformda boş
  webhookSecret: text("webhook_secret").notNull(),
  webhookToken: text("webhook_token").notNull().default(sql`gen_random_uuid()::text`), // #30: URL'de taşınan tahmin edilemez jeton; imza anahtarıyla karışmaz
  autoAccept: boolean("auto_accept").notNull().default(false),
  lastCatalogPushAt: ts("last_catalog_push_at"), // saatlik katalog/stok push cron'u; null = hiç gönderilmedi
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("platform_connections_uq").on(t.storeId, t.platform), uniqueIndex("platform_connections_token_uq").on(t.webhookToken)]);

export const productPlatformCodes = pgTable("product_platform_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  code: text("code").notNull(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
}, (t) => [uniqueIndex("product_platform_codes_uq").on(t.storeId, t.platform, t.code)]);

// ---- M7: reçete, tedarikçi, alış, üretim ----

/** Kalem 1 birim ürün/seçenek için; ara üründe bir parti (products.yield_milli) için. lib/core/recipe.ts */
export const recipeItems = pgTable("recipe_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  productId: uuid("product_id").references(() => products.id, { onDelete: "cascade" }),
  optionId: uuid("option_id").references(() => options.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  qtyMilli: integer("qty_milli").notNull(),
}, (t) => [
  index("recipe_items_product_idx").on(t.productId),
  index("recipe_items_option_idx").on(t.optionId),
  check("recipe_items_owner_ck", sql`(${t.productId} is null) <> (${t.optionId} is null)`),
  check("recipe_items_qty_ck", sql`${t.qtyMilli} > 0`),
]);

export const suppliers = pgTable("suppliers", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  phone: text("phone"),
  taxNo: text("tax_no"),
  note: text("note"),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("suppliers_tenant_idx").on(t.tenantId)]);

/** Tutarlar KDV dahil kuruş. İptal = ters alis hareketleri, maliyet geri alınmaz. */
export const purchases = pgTable("purchases", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
  docNo: text("doc_no"),
  date: date("date", { mode: "string" }).notNull(),
  total: integer("total").notNull(),
  note: text("note"),
  status: purchaseStatus("status").notNull().default("kayitli"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("purchases_tenant_date_idx").on(t.tenantId, t.date), index("purchases_supplier_idx").on(t.supplierId)]);

export const purchaseLines = pgTable("purchase_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  purchaseId: uuid("purchase_id").notNull().references(() => purchases.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  qtyMilli: integer("qty_milli").notNull(),
  unitCost: integer("unit_cost").notNull(),
  total: integer("total").notNull(),
  vatRate: integer("vat_rate"), // alım anında ürün oranından dondurulur; eski satırlarda null → yevmiyede 153'e toplam
}, (t) => [index("purchase_lines_purchase_idx").on(t.purchaseId)]);

export const supplierPayments = pgTable("supplier_payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  supplierId: uuid("supplier_id").notNull().references(() => suppliers.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  method: supplierPayMethod("method").notNull(),
  date: date("date", { mode: "string" }).notNull(),
  note: text("note"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("supplier_payments_supplier_idx").on(t.supplierId)]);

export const productions = pgTable("productions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  batchesMilli: integer("batches_milli").notNull(),
  note: text("note"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("productions_tenant_idx").on(t.tenantId, t.createdAt)]);

// — M8: mali belge —
export const fiscalSettings = pgTable("fiscal_settings", {
  tenantId: uuid("tenant_id").primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("fake-earsiv"),
  series: text("series").notNull().default("CBP"),
  counter: integer("counter").notNull().default(0),
  channelModes: jsonb("channel_modes").notNull().$type<ChannelModes>().default(DEFAULT_MODES),
  fakeFail: boolean("fake_fail").notNull().default(false),
  nesApiKey: text("nes_api_key"), // #17 BYOK: kiracının NES API anahtarı, AES-256-GCM şifreli (card-vault deseni)
  nesApiUrl: text("nes_api_url"), // NES API kök adresi (sandbox/canlı); boşsa env/varsayılan
  nesSenderAlias: text("nes_sender_alias"), // GİB gönderici alias'ı; boşsa env/varsayılan
  okcProvider: text("okc_provider"), // #18: null = ÖKC kapalı
  okcSerial: text("okc_serial"),
  okcCounter: integer("okc_counter").notNull().default(0),
  okcFakeFail: boolean("okc_fake_fail").notNull().default(false),
  okcApiKey: text("okc_api_key"), // BYOK bulut sağlayıcı (parasut/uyumsoft): AES-256-GCM şifreli (card-vault deseni)
  okcApiUrl: text("okc_api_url"), // kiracının sağlayıcı API kök adresi (sandbox/canlı)
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

// #41: zamanlanmış rapor e-postası (cron sabah gönderir; kapatılmışsa dokunmaz)
export const reportSettings = pgTable("report_settings", {
  tenantId: uuid("tenant_id").primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  daily: boolean("daily").notNull().default(false),
  weekly: boolean("weekly").notNull().default(false),
  monthly: boolean("monthly").notNull().default(false), // #43: aylık konsolide rapor
  lastDailyAt: ts("last_daily_at"),
  lastWeeklyAt: ts("last_weekly_at"),
  lastMonthlyAt: ts("last_monthly_at"),
});

export const fiscalDocuments = pgTable("fiscal_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  saleId: uuid("sale_id").notNull().unique().references(() => sales.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("earsiv"),
  status: fiscalDocStatus("status").notNull().default("pending"),
  buyer: jsonb("buyer").notNull().$type<Buyer>(),
  ettn: uuid("ettn"),
  number: text("number"),
  url: text("url"),
  token: text("token").notNull().unique(),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  lastTryAt: ts("last_try_at"),
  cancelPending: boolean("cancel_pending").notNull().default(false),
  emailSentAt: ts("email_sent_at"),
  gibStatus: text("gib_status"), // #19: yalnız kind="efatura" — zarf | gonderildi | iletildi | kabul | red
  envelopeId: uuid("envelope_id").references(() => fiscalEnvelopes.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
  issuedAt: ts("issued_at"),
}, (t) => [index("fiscal_documents_status_idx").on(t.tenantId, t.status)]);

/** #19: GİB zarfı — e-Fatura belgeleri zarfla gönderilir, durumu sorgulanır. */
export const fiscalEnvelopes = pgTable("fiscal_envelopes", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  ettn: uuid("ettn").notNull().unique(),
  status: fiscalEnvelopeStatus("status").notNull().default("hazir"),
  sentAt: ts("sent_at"),
  respondedAt: ts("responded_at"),
  lastError: text("last_error"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("fiscal_envelopes_status_idx").on(t.tenantId, t.status)]);

// — İade tutanağı / alıcı iade faturası: e-Arşiv'li satışın kısmi iadesi (ya da iptali reddedilen tam iade). —
export const fiscalRefunds = pgTable("fiscal_refunds", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  refundSaleId: uuid("refund_sale_id").notNull().unique().references(() => sales.id, { onDelete: "cascade" }),
  fiscalDocId: uuid("fiscal_doc_id").notNull().references(() => fiscalDocuments.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().$type<"tutanak" | "alici_faturasi">(),
  buyerInvoiceNo: text("buyer_invoice_no"),
  buyerInvoiceDate: date("buyer_invoice_date"),
  resolvedAt: ts("resolved_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("fiscal_refunds_open_idx").on(t.tenantId, t.resolvedAt)]);

// — M9a: kasa olayı (sepetten silme / sepeti boşaltma). Değişmez; kimlik istemcide. —
export const registerEvents = pgTable("register_events", {
  id: uuid("id").primaryKey(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  deviceId: uuid("device_id").notNull().references(() => devices.id),
  shiftId: uuid("shift_id").notNull().references(() => shifts.id),
  staffId: uuid("staff_id").notNull().references(() => staff.id),
  at: ts("at").notNull(),
  type: text("type").notNull(), // line_removed | cart_cleared
  lines: jsonb("lines").notNull().$type<RemovedLine[]>(),
  total: integer("total").notNull(),
  syncedAt: ts("synced_at").notNull().defaultNow(),
}, (t) => [index("register_events_at_idx").on(t.tenantId, t.storeId, t.at)]);

// — M9b: abonelik ödemeleri. RLS yok (sağlayıcı geri bildirimi kiracı bağlamsız gelir); yalnız lib/billing erişir. —
export const billingPayments = pgTable("billing_payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  provider: text("provider").notNull(),
  period: text("period").notNull(), // aylik | yillik
  amount: integer("amount").notNull(), // kuruş, KDV dahil; taban + ek şube/terminal (ödeme anı fotoğrafı)
  stores: integer("stores").notNull().default(0), // ödeme anındaki şube sayısı
  devices: integer("devices").notNull().default(0), // ödeme anındaki aktif terminal sayısı
  status: text("status").notNull().default("bekliyor"), // bekliyor | odendi | basarisiz | iade_talep | iade
  providerRef: text("provider_ref"),
  refundRequestedAt: ts("refund_requested_at"), // #15: iade talebi
  refundReason: text("refund_reason"), // hatali | satissiz | diger
  refundNote: text("refund_note"),
  refundedAt: ts("refunded_at"),
  periodEnd: ts("period_end"),
  createdAt: ts("created_at").notNull().defaultNow(),
  paidAt: ts("paid_at"),
}, (t) => [index("billing_payments_tenant_idx").on(t.tenantId, t.createdAt)]);

// — #14: SaaS'ın kendi abonelik e-Arşiv faturaları (satıcı ÇabukPOS, alıcı kiracı). RLS yok (geri bildirim kiracı bağlamsız); yalnız lib/billing erişir. —
export const billingInvoices = pgTable("billing_invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: uuid("payment_id").notNull().unique().references(() => billingPayments.id, { onDelete: "cascade" }),
  tenantId: tenantRef(),
  provider: text("provider").notNull().default("fake-earsiv"),
  status: text("status").notNull().default("pending"), // pending | issued | error
  buyer: jsonb("buyer").notNull(), // Buyer (core/fiscal)
  token: text("token").notNull().unique(),
  ettn: text("ettn"),
  number: text("number"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  lastTryAt: ts("last_try_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  issuedAt: ts("issued_at"),
});

// — #14: SaaS e-Arşiv sayaç (yıl başına sıra; numara yalnız başarılı kesimde yanar). —
export const billingInvoiceCounters = pgTable("billing_invoice_counters", {
  year: integer("year").primaryKey(),
  counter: integer("counter").notNull().default(0),
});

// — #33: Sadakat puanı (ayar kiracı başına tek satır; defter işaretli puan hareketleri). RLS'li. —
export const loyaltyPointKind = pgEnum("loyalty_point_kind", ["kazanc", "harcanma", "iade", "duzeltme"]);
export const loyaltySettings = pgTable("loyalty_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  enabled: boolean("enabled").notNull().default(false),
  kurusPerPoint: integer("kurus_per_point").notNull().default(10000), // her X kuruş harcamaya 1 puan
  kurusPerRedeem: integer("kurus_per_redeem").notNull().default(100), // 1 puan = X kuruş indirim
  minRedeemPoints: integer("min_redeem_points").notNull().default(10), // en az bu puanla harcanabilir
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("loyalty_settings_tenant_uq").on(t.tenantId)]);

/** Puan defteri: bakiye = tüm hareketlerin işaretli toplamı (kazanc +, harcanma −, iade/düzeltme ±). */
export const loyaltyEvents = pgTable("loyalty_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
  kind: loyaltyPointKind("kind").notNull(),
  points: integer("points").notNull(), // işaretli puan
  note: text("note"),
  actor: text("actor").notNull(), // user:<id> | device:<id>
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("loyalty_events_customer_idx").on(t.tenantId, t.customerId, t.createdAt)]);

// — #33: Hediye kartı (kod kiracı içinde tek; bakiye kuruş; olay defteri ile iz sürülür). RLS'li. —
export const giftCardStatus = pgEnum("gift_card_status", ["aktif", "bitti", "iptal"]);
export const giftCardEventKind = pgEnum("gift_card_event_kind", ["harcama", "yukleme", "iade", "iptal"]);
export const giftCards = pgTable("gift_cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  code: text("code").notNull(),
  initialKurus: integer("initial_kurus").notNull(),
  balanceKurus: integer("balance_kurus").notNull(),
  status: giftCardStatus("status").notNull().default("aktif"),
  expiresAt: ts("expires_at"),
  note: text("note"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("gift_cards_code_uq").on(t.tenantId, t.code),
  index("gift_cards_status_idx").on(t.tenantId, t.status, t.createdAt),
]);

export const giftCardEvents = pgTable("gift_card_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  cardId: uuid("card_id").notNull().references(() => giftCards.id, { onDelete: "cascade" }),
  saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
  kind: giftCardEventKind("kind").notNull(),
  amountKurus: integer("amount_kurus").notNull(), // işaretli: yükleme/iade +, harcama −, iptal 0
  note: text("note"),
  actor: text("actor").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("gift_card_events_card_idx").on(t.tenantId, t.cardId, t.createdAt)]);

// — #33: Kupon motoru (kod kiracı içinde tek; kullanım defteri tek satışta tek kullanımı zorunlu kılar). RLS'li. —
export const couponKind = pgEnum("coupon_kind", ["yuzde", "tutar", "teslimat"]);
export const couponStatus = pgEnum("coupon_status", ["acik", "kapali"]);
export const coupons = pgTable("coupons", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  code: text("code").notNull(),
  kind: couponKind("kind").notNull(),
  value: integer("value").notNull(), // yuzde: 1-100; tutar: kuruş; teslimat: 0
  minSubtotal: integer("min_subtotal").notNull().default(0), // kuruş
  maxDiscount: integer("max_discount"), // yuzde üst sınırı (kuruş); null = sınırsız
  startsAt: ts("starts_at"),
  endsAt: ts("ends_at"),
  usageLimit: integer("usage_limit"), // toplam kullanım; null = sınırsız
  perCustomerLimit: integer("per_customer_limit").notNull().default(1),
  usedCount: integer("used_count").notNull().default(0),
  status: couponStatus("status").notNull().default("acik"),
  note: text("note"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("coupons_code_uq").on(t.tenantId, t.code),
  index("coupons_status_idx").on(t.tenantId, t.status, t.createdAt),
]);

export const couponUses = pgTable("coupon_uses", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  couponId: uuid("coupon_id").notNull().references(() => coupons.id, { onDelete: "cascade" }),
  customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
  saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
  discountKurus: integer("discount_kurus").notNull(),
  usedAt: ts("used_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("coupon_uses_sale_uq").on(t.couponId, t.saleId),
  index("coupon_uses_customer_idx").on(t.tenantId, t.couponId, t.customerId, t.usedAt),
]);

// — M9c: ajans erişim anahtarları. RLS yok (anahtar kiracı bilinmeden hash ile aranır, devices gibi); yalnız lib/integrations/keys erişir, her sorguda tenantId. —
export const integrationKeys = pgTable("integration_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  name: text("name").notNull(),
  scope: text("scope").notNull().default("stats"), // stats | growth
  prefix: text("prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: ts("created_at").notNull().defaultNow(),
  lastUsedAt: ts("last_used_at"),
  revokedAt: ts("revoked_at"),
}, (t) => [index("integration_keys_tenant_idx").on(t.tenantId)]);

// — Dış ödeme özeti (YanındaPOS → ÇabukPOS tek yönlü referans). Satış/fiş değildir; mali belge üretmez. —
export const externalPayments = pgTable("external_payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").references(() => stores.id, { onDelete: "set null" }),
  source: text("source").notNull(), // ör. "yanindapos"
  externalId: text("external_id").notNull(), // kaynak sistemdeki tekil kimlik (idempotency)
  amount: integer("amount").notNull(), // kuruş, > 0
  currency: text("currency").notNull().default("TRY"),
  method: text("method").notNull().default("other"), // nakit | kart | havale | other
  paidAt: ts("paid_at").notNull(),
  reference: text("reference"),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [
  uniqueIndex("external_payments_idempotency_uq").on(t.tenantId, t.source, t.externalId),
  index("external_payments_tenant_idx").on(t.tenantId, t.paidAt),
]);

// — #49: rezervasyon —
export const reservationStatus = pgEnum("reservation_status", ["bekliyor", "onaylandi", "geldi", "gelmedi", "iptal"]);
export const reservations = pgTable("reservations", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  guests: integer("guests").notNull(),
  at: ts("at").notNull(),
  durationMinutes: integer("duration_minutes").notNull().default(90),
  tableId: uuid("table_id").references(() => tables.id, { onDelete: "set null" }),
  status: reservationStatus("status").notNull().default("bekliyor"),
  note: text("note"),
  createdAt: ts("created_at").notNull().defaultNow(),
}, (t) => [index("reservations_tenant_idx").on(t.tenantId, t.at)]);

/** Public-link identity lookup before tenant is known; no customer data. Every admin query is tenant/store scoped. */
export const reservationSettings = pgTable("reservation_settings", {
  storeId: uuid("store_id").primaryKey().references(() => stores.id, { onDelete: "cascade" }),
  tenantId: tenantRef(),
  token: uuid("token").notNull().defaultRandom().unique(),
  enabled: boolean("enabled").notNull().default(false),
  openMinute: integer("open_minute").notNull().default(600),
  closeMinute: integer("close_minute").notNull().default(1320),
  durationMinutes: integer("duration_minutes").notNull().default(90),
  slotMinutes: integer("slot_minutes").notNull().default(30),
  advanceDays: integer("advance_days").notNull().default(30),
}, t => [check("reservation_settings_range", sql`${t.openMinute} >= 0 and ${t.closeMinute} <= 1440 and ${t.closeMinute} > ${t.openMinute} and ${t.durationMinutes} between 15 and 360 and ${t.slotMinutes} in (15,30,60) and ${t.advanceDays} between 1 and 90`)]);

/** Dış kurye (YNR) işinin son bilinen durumu. Sevk anında yazılır, cron ile tazelenir; kasa panosu bunu okur. */
export const courierJobs = pgTable("courier_jobs", {
  tenantId: tenantRef(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "cascade" }),
  tabId: uuid("tab_id").notNull(),
  provider: text("provider").notNull(),
  status: text("status").notNull(),
  courierName: text("courier_name"),
  etaMinutes: integer("eta_minutes"),
  collectionMinor: integer("collection_minor"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.tenantId, t.tabId] })]);
