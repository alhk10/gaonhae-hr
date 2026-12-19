import { supabase } from '@/integrations/supabase/client';
import type { SmBranch } from './brandService';
import type { Platform, PlatformCaption } from '@/lib/social/platforms';

export type RegenMode =
  | 'initial'
  | 'shorter'
  | 'professional'
  | 'exciting'
  | 'family-friendly'
  | 'tone-test';

export interface GenerateCaptionInput {
  branch: SmBranch;
  content_type: string;
  platforms: Platform[];
  event_name?: string | undefined;
  student_name?: string | undefined;
  instructor_name?: string | undefined;
  notes_for_ai?: string | undefined;
  tags?: string[] | undefined;
  mode?: RegenMode | undefined;
  /** When refining via shorter/professional/etc., the platform whose caption is being rewritten */
  refine_platform?: Platform | undefined;
  current_caption?: string | undefined;
}

export type CaptionResponse = Partial<Record<Platform, PlatformCaption>>;

export async function generateCaption(input: GenerateCaptionInput): Promise<CaptionResponse> {
  const { data, error } = await supabase.functions.invoke('social-generate-caption', {
    body: input,
  });
  if (error) {
    const msg = (error as any)?.context?.error || error.message || 'AI caption generation failed';
    throw new Error(msg);
  }
  if (!data || (data as any).error) {
    throw new Error((data as any)?.error || 'AI caption generation failed');
  }
  return data as CaptionResponse;
}

export interface GenerateImageInput {
  branch: string;
  caricature_id: string;
  prompt: string;
  aspect_ratio?: '1:1' | '4:5' | '9:16' | undefined;
  post_id?: string | null | undefined;
}

export interface GeneratedImage {
  url: string;
  path: string;
  mime: string;
}

export async function generateAiImage(input: GenerateImageInput): Promise<GeneratedImage> {
  const { data, error } = await supabase.functions.invoke('social-generate-image', {
    body: input,
  });
  if (error) {
    const msg = (error as any)?.context?.error || error.message || 'AI image generation failed';
    throw new Error(msg);
  }
  if (!data || (data as any).error) {
    throw new Error((data as any)?.error || 'AI image generation failed');
  }
  return data as GeneratedImage;
}
