// 部屋専用情報（postdials）を、必要な項目だけ指定して1件読む。
// Firestore SDK の getDoc は文書全体を受信するため、項目を指定できる REST API を使う。
// 集合ポストの開錠番号はここに追加しない（サイボウズで管理し、しおりでは扱わない）。
const STATUS_FIELDS = ["tokenIsActive", "tokenExpiresAt"];

export const ROOM_PROPERTY_FIELDS = Object.freeze(["propertyNo"]);

export const WIFI_SSID_FIELDS = Object.freeze(["Wi-Fi_SSID", "Wi-Fi SSID", "WiFi_SSID", "wifi_ssid", "wifiSsid", "ssid", "SSID"]);
export const WIFI_PASS_FIELDS = Object.freeze(["Wi-Fi_PASS", "Wi-Fi PASS", "WiFi_PASS", "wifi_pass", "wifiPass", "password", "PASS", "Password", "パスワード"]);

export const ROOM_CARD_FIELDS = Object.freeze([
  ...ROOM_PROPERTY_FIELDS, "propertyName", "room", "roomNo",
  "deliveryBox", "deliveryBoxCode", "bicycleParking", "bicycleSpace",
  ...WIFI_SSID_FIELDS, ...WIFI_PASS_FIELDS
]);

function decodeValue(value) {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return { toDate: () => new Date(value.timestampValue) };
  return null;
}

export async function readRoomRecord(db, token, fields, fetchImpl = fetch) {
  // 発行済みのtokenと同じ文字種・長さだけを受け付ける。
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) return null;

  const { projectId, apiKey } = db.app.options;
  const params = new URLSearchParams({ key: apiKey });
  for (const field of [...STATUS_FIELDS, ...fields]) params.append("mask.fieldPaths", "`" + field + "`");

  const response = await fetchImpl(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/postdials/${token}?${params}`,
    { cache: "no-store" }
  );
  if (response.status === 404) return null;
  // URLにtokenを含むため、エラーには状態コードだけを残す。
  if (!response.ok) throw new Error(`Room record request failed (${response.status})`);

  const { fields: values = {} } = await response.json();
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, decodeValue(value)]));
}
