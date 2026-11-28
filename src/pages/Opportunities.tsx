import { useData } from '../lib/data';
import { CATEGORY } from '../lib/labels';
import type { CategoryId } from '../lib/types';
import { ProjectList } from '../components/ProjectList';
import { PageHead, Notice } from '../components/ui';

export function Opportunities({ category }: { category?: CategoryId }) {
  const { items } = useData();
  if (!category) {
    return (
      <div>
        <PageHead eyebrow="Catálogo verificado" title="Todas las oportunidades">
          Cada ficha está respaldada por fuentes oficiales con fecha de consulta. La puntuación mide transparencia, claridad y facilidad; no es una predicción de ganancias.
        </PageHead>
        <ProjectList items={items} />
      </div>
    );
  }
  const c = CATEGORY[category];
  return (
    <div>
      <PageHead eyebrow="Categoría" title={c.label}>{c.blurb}</PageHead>
      <div style={{ marginBottom: 16 }}>
        <Notice kind={category === 'testnets' ? 'warn' : category === 'bandwidth' ? 'warn' : 'info'}>
          <strong>Qué evaluar:</strong> {c.evaluate.join(' · ')}.
          {category === 'bandwidth' && <> Compartir tu conexión significa que terceros navegan o envían tráfico con tu IP.</>}
          {category === 'testnets' && <> Muchas testnets nunca reparten nada: trata los puntos como valor cero hasta que haya una distribución confirmada.</>}
          {category === 'mining' && <> La minería casi nunca es rentable sin electricidad barata: calcula con tu precio del kWh en la calculadora antes de dedicarle el equipo. Ninguna ficha promete ganancias.</>}
          {category === 'nodes' && <> Distingue entre nodos que requieren capital o staking y los que se pueden ejecutar sin inversión.</>}
        </Notice>
      </div>
      <ProjectList items={items} fixedCategory={category} />
    </div>
  );
}
