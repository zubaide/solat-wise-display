export function TarawihScreen() {
  return (
    <div className="fixed inset-0 z-[9000] flex flex-col items-center justify-center bg-[oklch(0.18_0.04_250)] px-[5vw] text-center">
      <p className="font-display text-[4.5vw] font-extrabold leading-tight text-[oklch(0.82_0.14_85)]">
        Solat Tarawih sedang berlangsung
      </p>
      <div className="my-[4vh] h-1 w-[20vw] rounded-full bg-[oklch(0.82_0.14_85)]" />
      <p className="font-display text-[2.5vw] font-semibold text-[oklch(0.97_0.01_90)]">
        Luruskan dan rapatkan saf
      </p>
    </div>
  );
}
