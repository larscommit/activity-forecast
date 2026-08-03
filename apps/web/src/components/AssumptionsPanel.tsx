interface AssumptionsPanelProps {
  assumptions: string[];
  generatedAt: string;
}

export function AssumptionsPanel({ assumptions, generatedAt }: AssumptionsPanelProps) {
  return (
    <section className="panel assumptions" aria-labelledby="assumptions-heading">
      <h2 className="panel__title" id="assumptions-heading">
        Assumptions and limitations
      </h2>
      <ul className="assumptions__list">
        {assumptions.map((assumption) => (
          <li key={assumption}>{assumption}</li>
        ))}
      </ul>
      <p className="assumptions__footer">Forecast generated {generatedAt}. Data from Open-Meteo.</p>
    </section>
  );
}
