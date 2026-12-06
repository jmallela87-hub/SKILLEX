import { supabase } from '@/lib/supabase';
import { AppError, toMessage, unwrap } from '@/lib/errors';

export interface PortfolioItem {
  id: string;
  user_id: string;
  title: string;
  description: string;
  skill_name: string;
  project_url: string;
  created_at: string;
}

export async function getPortfolioItems(userId: string): Promise<PortfolioItem[]> {
  const { data, error } = await supabase.from('portfolio_items').select('*').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw new AppError(toMessage(error));
  return (data ?? []) as PortfolioItem[];
}

export async function createPortfolioItem(item: Pick<PortfolioItem, 'user_id' | 'title' | 'description' | 'skill_name' | 'project_url'>): Promise<void> {
  unwrap(await supabase.from('portfolio_items').insert({
    ...item,
    title: item.title.trim(), description: item.description.trim(), skill_name: item.skill_name.trim(), project_url: item.project_url.trim(),
  }));
}

export async function deletePortfolioItem(id: string): Promise<void> {
  unwrap(await supabase.from('portfolio_items').delete().eq('id', id));
}
