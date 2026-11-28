import { getSupabaseAdminClient } from '../config/supabase.js';
import { getPaginationRange, mapSupabaseError } from './repositoryUtils.js';

export function createSubmissionRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({
      status = null,
      submissionType = null,
      dataOrigin = null,
      page = 1,
      limit = 20,
    } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('submissions')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: true });

      if (status) {
        query = query.eq('status', status);
      }

      if (submissionType) {
        query = query.eq('submission_type', submissionType);
      }

      if (dataOrigin) {
        query = query.eq('data_origin', dataOrigin);
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar fila de submissões.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('submissions')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar submissão.');
      return data || null;
    },

    async create(payload) {
      const client = getClient();
      const { data, error } = await client
        .from('submissions')
        .insert(payload)
        .select('*')
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao registrar submissão.');
      return data;
    },

    async update(id, payload) {
      const client = getClient();
      const { data, error } = await client
        .from('submissions')
        .update(payload)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar submissão.');
      return data || null;
    },

    async existsByExternalUrl(url) {
      if (!url) return false;
      const client = getClient();

      const [proofRes, payloadRes] = await Promise.all([
        client
          .from('submissions')
          .select('id')
          .eq('proof_url', url)
          .limit(1),
        client
          .from('submissions')
          .select('id')
          .eq('payload->>external_url', url)
          .limit(1),
      ]);

      if (proofRes.error) {
        throw mapSupabaseError(proofRes.error, 'Erro ao verificar duplicidade na fila.');
      }
      if (payloadRes.error) {
        throw mapSupabaseError(payloadRes.error, 'Erro ao verificar duplicidade de link na fila.');
      }

      return Boolean((proofRes.data && proofRes.data.length > 0) || (payloadRes.data && payloadRes.data.length > 0));
    },

    async countByStatus(status = 'pending') {
      const client = getClient();
      const { count, error } = await client
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('status', status);

      if (error) throw mapSupabaseError(error, 'Erro ao contar submissões.');
      return count ?? 0;
    },
  };
}

export const submissionRepository = createSubmissionRepository();
