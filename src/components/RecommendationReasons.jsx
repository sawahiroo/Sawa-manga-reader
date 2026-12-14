export function RecommendationStatus({ recommendations }) {
  if (!recommendations) return <p role="status">Chargement des suggestions…</p>;
  if (recommendations.failed) return <p role="status">Suggestions indisponibles pour le moment.</p>;
  return <p>Les suggestions apparaissent lorsque tes favoris ou tes lectures récentes partagent des genres avec des séries à découvrir.</p>;
}

export default function RecommendationReasons({ reasons }) {
  return (
    <span className="recommendation-reasons">
      {reasons.map(({ kind, genre, title }) => (
        <span key={kind}>
          {kind === 'favorite' ? `${genre} · Genre partagé avec ton favori « ${title} »` : `${genre} · Genre de tes lectures régulières récentes`}
        </span>
      ))}
    </span>
  );
}
