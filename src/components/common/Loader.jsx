export default function Loader({ isLoading = true, tagline = false }) {
  if (!isLoading) return null;
  return (
    <div className="kx-load" role="status" aria-label="Loading Konnet">
      <div className="kx-orbit"><img src="/konnet-network-mark.svg" alt="" /></div>
      <strong>konnet</strong>
      {tagline && <small>Closer, through connection.</small>}
    </div>
  );
}
