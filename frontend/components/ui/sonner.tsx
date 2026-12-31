"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"

function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-center"
      closeButton
      offset={24}
      mobileOffset={{ bottom: 88 }}
      toastOptions={{
        classNames: {
          toast: "!rounded-2xl !border-0 !bg-foreground !font-sans !text-base !text-white",
          description: "!text-white/80",
          actionButton: "!h-9 !bg-transparent !px-3 !text-sm !font-bold !text-gold",
          closeButton: "!border-0 !bg-foreground !text-white",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
