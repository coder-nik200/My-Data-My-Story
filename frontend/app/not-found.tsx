export default function NotFound() {
  return (
    <main style={{minHeight:"100vh",display:"grid",placeItems:"center",background:"#101114",color:"#f1f0eb"}}>
      <section style={{textAlign:"center"}}>
        <p style={{fontSize:12,letterSpacing:"0.12em",textTransform:"uppercase",color:"#969ba5"}}>404 · Page not found</p>
        <h1 style={{fontFamily:"Georgia, serif",fontWeight:400}}>This page is outside the record.</h1>
        <a href="/" style={{color:"#f1f0eb",textDecoration:"underline",textUnderlineOffset:"4px"}}>Return to overview</a>
      </section>
    </main>
  );
}
