import * as React from 'react';
import Giscus from '@giscus/react';

interface Props {
  repo: `${string}/${string}`;
  repoId: string;
  category: string;
  categoryId: string;
  mapping: 'pathname' | 'url' | 'title';
  lang: 'en' | 'zh-CN';
  i18n: {
    heading: string;
    login_hint: string;
  };
}

export default function GiscusIsland({ repo, repoId, category, categoryId, mapping, lang, i18n }: Props): React.ReactElement | null {
  // Skip rendering entirely when env vars are not configured — avoids Giscus's
  // "configuration error" UI on local/preview builds without secrets.
  if (!repoId || !categoryId) {
    return null;
  }
  return (
    <section className="my-8">
      <h3 className="text-sm font-semibold mb-1">{i18n.heading}</h3>
      <p className="text-xs muted mb-3">{i18n.login_hint}</p>
      <Giscus
        id="comments"
        repo={repo}
        repoId={repoId}
        category={category}
        categoryId={categoryId}
        mapping={mapping}
        strict="0"
        reactionsEnabled="1"
        emitMetadata="0"
        inputPosition="bottom"
        theme="preferred_color_scheme"
        lang={lang}
        loading="lazy"
      />
    </section>
  );
}
