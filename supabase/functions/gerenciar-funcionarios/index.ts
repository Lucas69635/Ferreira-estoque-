import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const permissionKeys = [
  "pode_entrada",
  "pode_retirada",
  "pode_perda",
  "pode_transferencia",
  "pode_ver_historico",
  "pode_relatorios",
  "pode_configurar",
] as const;

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey || !authHeader) {
    return response({ error: "Configuração do servidor incompleta." }, 500);
  }

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await callerClient.auth.getUser();
  if (authError || !authData.user) return response({ error: "Sessão inválida. Entre novamente." }, 401);

  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: caller, error: callerError } = await adminClient
    .from("funcionarios")
    .select("user_id,ativo,admin")
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (callerError) return response({ error: "Não foi possível validar as permissões." }, 500);
  if (!caller || caller.ativo !== true || caller.admin !== true) {
    return response({ error: "Apenas um administrador ativo pode gerenciar funcionários." }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return response({ error: "Dados inválidos." }, 400);
  }

  const nome = String(body.nome ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const targetUserId = String(body.user_id ?? "").trim();
  const permissions: Record<string, boolean> = {};
  for (const key of permissionKeys) permissions[key] = body[key] === true;

  if (body.action === "create") {
    if (!nome || !email || password.length < 8) {
      return response({ error: "Informe nome, e-mail e senha com pelo menos 8 caracteres." }, 400);
    }

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nome },
    });
    if (createError || !created.user) {
      return response({ error: createError?.message ?? "Não foi possível criar o acesso." }, 400);
    }

    const { error: insertError } = await adminClient.from("funcionarios").insert({
      user_id: created.user.id,
      nome,
      ativo: true,
      admin: false,
      ...permissions,
    });

    if (insertError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return response({ error: "A conta foi revertida porque não foi possível salvar o funcionário: " + insertError.message }, 500);
    }
    return response({ success: true, message: "Funcionário cadastrado." }, 201);
  }

  if (body.action === "update") {
    if (!targetUserId || !nome) return response({ error: "Funcionário e nome são obrigatórios." }, 400);
    if (targetUserId === authData.user.id) {
      return response({ error: "Use outro administrador para alterar suas próprias permissões." }, 400);
    }

    const { data: target, error: targetError } = await adminClient
      .from("funcionarios").select("user_id,admin").eq("user_id", targetUserId).maybeSingle();
    if (targetError) return response({ error: "Não foi possível localizar o funcionário." }, 500);
    if (!target || target.admin === true) return response({ error: "Funcionário não encontrado ou protegido." }, 404);

    const { error: updateError } = await adminClient.from("funcionarios").update({
      nome,
      ativo: body.ativo === true,
      ...permissions,
    }).eq("user_id", targetUserId);
    if (updateError) return response({ error: updateError.message }, 500);
    return response({ success: true, message: "Permissões atualizadas." });
  }

  return response({ error: "Ação inválida." }, 400);
});
