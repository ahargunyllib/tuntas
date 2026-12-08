type TelemetryShutdown = () => Promise<void>;

const registered: TelemetryShutdown[] = [];

export const registerTelemetryShutdown = (shutdown: TelemetryShutdown) => {
  registered.push(shutdown);
};

export const flushTelemetry = async () => {
  await Promise.all(
    registered.map(async (shutdown) => {
      await shutdown();
    })
  );
};
