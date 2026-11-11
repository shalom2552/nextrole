import { type EntityType, entityTitle } from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Page } from "../components/Page";
import { useEntityList } from "./api";
import { CreateEntityDialog } from "./CreateEntityDialog";
import { listedFields, webKindPart } from "./fields/kinds";
import { recordPath } from "./paths";

// Every record of a type as a table; the title opens the record. Search, sort, filter and views come with the list toolkit.
export function EntityListPage({ type }: { type: EntityType }) {
  const list = useEntityList(type);
  const [creating, setCreating] = useState(false);
  const title = type.fields.filter((field) => field.key === type.titleField);
  const columns = [...title, ...listedFields(type.fields).filter((field) => field.key !== type.titleField)];

  return (
    <Page
      title={type.labels.plural}
      actions={
        <Button size="sm" onClick={() => setCreating(true)}>
          <PlusIcon />
          New {type.labels.singular}
        </Button>
      }
    >
      {list.isPending && <Skeleton className="h-40 w-full" />}
      {list.isError && <p className="text-sm text-destructive">{list.error.message}</p>}
      {list.data?.length === 0 && <p className="text-muted-foreground">No {type.labels.plural.toLowerCase()} yet.</p>}
      {list.data && list.data.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((field) => (
                <TableHead key={field.key}>{field.label}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.data.map((record) => (
              <TableRow key={record.id}>
                {columns.map((field) => {
                  const Cell = webKindPart(field).Cell;
                  return (
                    <TableCell key={field.key} className="whitespace-normal">
                      {field.key === type.titleField ? (
                        <Link to={recordPath(type, record.id)} className="font-medium underline-offset-4 hover:underline">
                          {entityTitle(type, record.values)}
                        </Link>
                      ) : (
                        Cell && <Cell field={field} value={record.values[field.key]} />
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <CreateEntityDialog type={type} open={creating} onOpenChange={setCreating} />
    </Page>
  );
}
