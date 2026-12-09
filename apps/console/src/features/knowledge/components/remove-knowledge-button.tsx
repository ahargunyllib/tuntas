import { Trash2Icon } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/components/ui/alert-dialog";
import { Button } from "@/shared/components/ui/button";
import { Spinner } from "@/shared/components/ui/spinner";

const KINDS = {
  document: {
    noun: "document",
    description:
      "The AI stops answering from it from the next message. Past Conversations still name it as a source.",
  },
  qa_entry: {
    noun: "Q&A entry",
    description:
      "The AI stops answering from it from the next message. Past Conversations still name its question as a source.",
  },
} as const;

export const RemoveKnowledgeButton = ({
  kind,
  title,
  isRemoving,
  onRemove,
}: {
  kind: keyof typeof KINDS;
  title: string;
  isRemoving: boolean;
  onRemove: () => void;
}) => {
  const { noun, description } = KINDS[kind];
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog onOpenChange={setOpen} open={open}>
      <AlertDialogTrigger
        render={
          <Button
            aria-label={`Remove ${title}`}
            disabled={isRemoving}
            size="icon"
            variant="ghost"
          />
        }
      >
        {isRemoving ? <Spinner /> : <Trash2Icon />}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-danger-soft text-danger">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Remove {title}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep {noun}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
            variant="destructive"
          >
            Remove {noun}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
