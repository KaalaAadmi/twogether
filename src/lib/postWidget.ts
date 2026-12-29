import { api } from '@convex/_generated/api';
import { useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import { Directory, File } from 'expo-file-system';
import { widgetsDirectory } from 'expo-widgets';
import { useEffect } from 'react';

import { getUploadKey, siteUrl } from '@/lib/device';

export type Latest = FunctionReturnType<typeof api.posts.latest>;
/** What the widget draws. `image` is a local file the widget can read; `url` opens the post. */
export type PostProps = { from: string; text?: string; image?: string; url?: string };

// One picture at a time, named after its post, so a stale one is never left behind for the widget to pick up.
function clearPictures(keep?: string) {
  if (!widgetsDirectory) return;
  for (const f of new Directory(widgetsDirectory).list()) {
    if (f instanceof File && f.name.startsWith('post-') && f.name !== keep) f.delete();
  }
}

let shown = '';
const draw = async (p: PostProps) => (await import('@/widgets/PostWidget')).default.updateSnapshot(p);

export async function showPost(post: Latest) {
  if (!post) return clearPostWidget(); // the sender deleted it, or there is nothing yet
  if (post.id === shown) return;
  let image: string | undefined;
  if (post.url && widgetsDirectory) {
    const file = new File(widgetsDirectory, `post-${post.id}.jpg`);
    if (!file.exists) await File.downloadFileAsync(post.url, file, { idempotent: true });
    image = file.uri;
  }
  clearPictures(`post-${post.id}.jpg`);
  await draw({ from: `From ${post.from}`, text: post.text || undefined, image, url: `twogether://post/${post.id}` });
  shown = post.id;
}

/** Sign-out, unpair, or a deleted post: nothing of theirs stays on the home screen. */
export async function clearPostWidget() {
  shown = '';
  clearPictures();
  await draw({ from: 'Nothing from your partner yet' });
}

/** For a phone woken in the background: asks with the upload key, as location uploads do. */
export async function refreshPostWidget() {
  const key = await getUploadKey();
  if (!key) return;
  const r = await fetch(`${siteUrl()}/latest-post`, { method: 'POST', headers: { authorization: `Bearer ${key}` } });
  if (r.ok) await showPost(((await r.json()) as { post: Latest }).post);
}

/** Keeps the widget current while the app is open. */
export function usePostWidgetSync() {
  const post = useQuery(api.posts.latest);
  const id = post === undefined ? undefined : (post?.id ?? null);
  useEffect(() => {
    if (post !== undefined) showPost(post).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the signed link changes hourly; only a new post matters
  }, [id]);
}
