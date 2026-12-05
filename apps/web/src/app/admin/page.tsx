import styles from "./admin.module.css";

const sections = [
  { number: "01", title: "Inquiries", description: "Review new project requests, selected services and client briefs.", status: "Waiting for API" },
  { number: "02", title: "Catalogue", description: "Manage Design and Technology services, packages and publication.", status: "Not connected" },
  { number: "03", title: "Activity", description: "Review the immutable record of inquiry and administrative events.", status: "Not connected" },
];

export default function AdminPage() {
  return (
    <main className={styles.workspace}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/">REEVIZIT<span> / ADMIN</span></a>
        <p className={styles.sideLabel}>WORKSPACE</p>
        <div className={styles.activeNav}>Overview <span>01</span></div>
        <p className={styles.sideNote}>Private operations workspace</p>
        <a className={styles.backLink} href="/">← View public site</a>
      </aside>
      <section className={styles.main}>
        <header className={styles.topbar}>
          <span>ADMINISTRATION / OVERVIEW</span>
          <span className={styles.access}>ACCESS SETUP REQUIRED</span>
        </header>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>REEVIZIT OPERATIONS</p>
          <h1>Good work starts<br />with <em>good oversight.</em></h1>
          <p className={styles.lede}>Your private workspace for reviewing inquiries and managing the services catalogue.</p>
        </div>
        <section className={styles.connection} aria-labelledby="connection-title">
          <div className={styles.connectionMark}>i</div>
          <div>
            <h2 id="connection-title">Admin access is not connected yet</h2>
            <p>This workspace is a visual foundation only. Authentication, role checks and live API data must be connected before private records or admin actions appear here.</p>
          </div>
        </section>
        <div className={styles.sectionHeading}>
          <div><p className={styles.eyebrow}>WORK AREAS</p><h2>Workspace overview</h2></div>
          <span>LIVE DATA NOT CONNECTED</span>
        </div>
        <div className={styles.cards}>
          {sections.map((section) => (
            <article className={styles.card} key={section.number}>
              <div className={styles.cardTop}><span>{section.number} / AREA</span><span className={styles.pending}>PENDING</span></div>
              <h3>{section.title}</h3>
              <p>{section.description}</p>
              <div className={styles.cardFoot}>{section.status}<span aria-hidden="true">↗</span></div>
            </article>
          ))}
        </div>
        <footer className={styles.footer}>REEVIZIT ADMINISTRATION <span>PRIVATE WORKSPACE · SETUP IN PROGRESS</span></footer>
      </section>
    </main>
  );
}
