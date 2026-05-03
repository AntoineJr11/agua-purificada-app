export default function Loading() {
  return (
    <div className="ac-hamster-overlay">
      <div className="ac-wheel-and-hamster" role="img" aria-label="Cargando">
        <div className="ac-wheel" />

        <div className="ac-hamster">
          <div className="ac-hamster__body">
            <div className="ac-hamster__head">
              <div className="ac-hamster__ear" />
              <div className="ac-hamster__eye" />
              <div className="ac-hamster__nose" />
            </div>

            <div className="ac-hamster__limb ac-hamster__limb--fr" />
            <div className="ac-hamster__limb ac-hamster__limb--fl" />
            <div className="ac-hamster__limb ac-hamster__limb--br" />
            <div className="ac-hamster__limb ac-hamster__limb--bl" />
            <div className="ac-hamster__tail" />
          </div>
        </div>

        <div className="ac-spoke" />
      </div>
    </div>
  );
}