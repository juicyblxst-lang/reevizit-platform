// Shared API infrastructure entrypoint.
// Domain modules consume these shared authentication and configuration mechanisms.
export {
  readConfig,
  isSupabaseConfigured,
} from "../config.js";
export {
  createAdminSession,
  endAdminSession,
  requireAdmin,
} from "../admin-auth.js";

export { createSupabaseGateway } from "./supabase.js";
