import { usesSections } from '@/features/uses/data';
import { useIntroReveal } from '@/shared/hooks/useIntroReveal';
import PageShell from '@/shared/layout/PageShell';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export default function UsesPage() {
  const { t } = useTranslation('uses');
  const containerRef = useRef<HTMLDivElement>(null);

  useIntroReveal(containerRef);

  return (
    <PageShell>
      <div ref={containerRef}>
        <p data-animate="intro" className="prose-landing mb-8">
          <Link to="/">{t('nav.back', { ns: 'common' })}</Link>
        </p>

        <section data-animate="intro" className="prose-landing">
          <h3>{t('title')}</h3>
          <p>{t('subtitle')}</p>

          {usesSections.map((section) => (
            <div key={section.titleKey}>
              <p>
                <strong>{t(section.titleKey)}</strong>
              </p>
              <ul>
                {section.items.map((item) => (
                  <li key={item.name}>
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noopener noreferrer">
                        {item.name}
                      </a>
                    ) : (
                      item.name
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </PageShell>
  );
}
