import { useEffect, useState } from "react";

export default function Countdown({ deadline, serverTime }) {
  const [remaining, setRemaining] = useState(null);

  useEffect(() => {
    const initialRemaining =
      new Date(deadline).getTime() -
      new Date(serverTime).getTime();

    const startedAt = performance.now();

    function tick() {
      const elapsed = performance.now() - startedAt;

      setRemaining(
        Math.max(
          0,
          Math.ceil((initialRemaining - elapsed) / 1000)
        )
      );
    }

    tick();

    const timer = setInterval(tick, 1000);

    return () => clearInterval(timer);
  }, [deadline, serverTime]);

  if (remaining === null) {
    return <strong>Loading countdown...</strong>;
  }

  if (remaining === 0) {
    return <strong>Deadline reached</strong>;
  }

  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;

  return (
    <strong>
      {String(hours).padStart(2, "0")}:
      {String(minutes).padStart(2, "0")}:
      {String(seconds).padStart(2, "0")}
    </strong>
  );
}