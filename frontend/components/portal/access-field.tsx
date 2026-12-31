import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

interface AccessFieldProps<T extends FieldValues> extends React.ComponentProps<typeof Input> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
}

export function AccessField<T extends FieldValues>({ control, name, label, ...input }: AccessFieldProps<T>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-1.5">
          <FormLabel className="font-semibold">{label}</FormLabel>
          <FormControl>
            <Input className="h-[46px] rounded-[14px] border-[1.5px] shadow-none md:text-base" {...input} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
