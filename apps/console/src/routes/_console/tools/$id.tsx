import { createFileRoute } from "@tanstack/react-router";

import { EditToolContainer } from "@/features/tools/containers/edit-tool-container";

const EditToolPage = () => {
  const { id } = Route.useParams();

  return <EditToolContainer toolId={id} />;
};

export const Route = createFileRoute("/_console/tools/$id")({
  component: EditToolPage,
});
