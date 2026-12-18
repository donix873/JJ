import { createClient } from "@supabase/supabase-js";
const required = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "PARTICIPANT_001_CODE",
  "PARTICIPANT_002_CODE",
  "ADMIN_EMAIL",
  "ADMIN_PASSWORD",
];
for (const key of required)
  if (!process.env[key]) throw new Error(`Missing ${key}`);
for (const key of required.filter((k) => /CODE|PASSWORD/.test(k)))
  if (process.env[key].trim().length < 16)
    throw new Error(`${key} must contain at least 16 characters`);
if (
  new Set([
    process.env.PARTICIPANT_001_CODE,
    process.env.PARTICIPANT_002_CODE,
    process.env.ADMIN_PASSWORD,
  ]).size !== 3
)
  throw new Error(
    "Participant codes and administrator password must all differ",
  );
const adminEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail))
  throw new Error("ADMIN_EMAIL must be a valid email address");
if (
  [
    "participant001@protocol.invalid",
    "participant002@protocol.invalid",
  ].includes(adminEmail)
)
  throw new Error("Admin email must be separate");
const client = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
// Paginate so reruns can safely finish a partially provisioned project.
const users = [];
for (let page = 1; ; page++) {
  const { data, error } = await client.auth.admin.listUsers({
    page,
    perPage: 100,
  });
  if (error) throw error;
  users.push(...data.users);
  if (data.users.length < 100) break;
}
for (const [email, password, number] of [
  ["participant001@protocol.invalid", process.env.PARTICIPANT_001_CODE, 1],
  ["participant002@protocol.invalid", process.env.PARTICIPANT_002_CODE, 2],
  [adminEmail, process.env.ADMIN_PASSWORD, null],
]) {
  let user = users.find((u) => u.email?.toLowerCase() === email);
  if (user) {
    const { error } = await client.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
    });
    if (error) throw error;
  }
  if (!user) {
    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    user = data.user;
  }
  const { error } = await client
    .from(number ? "participants" : "administrators")
    .upsert(number ? { user_id: user.id, number } : { user_id: user.id });
  if (error) throw error;
  console.log(
    number
      ? `PARTICIPANT 00${number} provisioned`
      : "Administrator provisioned",
  );
}
