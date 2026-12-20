import React, { useState } from 'react';
import { cva } from 'class-variance-authority';
import { Slot } from '@radix-ui/react-slot';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

// shadcn/ui New York Radix components with the platform's existing CSS tokens.
// https://ui.shadcn.com/docs/components/radix/dialog
const buttonVariants = cva('ui-button', {
  variants: {
    variant: {
      default: 'primary',
      outline: 'secondary',
      ghost: 'text-button',
    },
    size: { default: '', icon: 'icon-button' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

export function Button({ asChild = false, variant = 'default', size = 'default', className, ...props }) {
  const Component = asChild ? Slot : 'button';
  return <Component
    data-slot="button"
    data-variant={variant}
    data-size={size}
    className={buttonVariants({ variant, size, className })}
    {...props}
  />;
}

export function Skeleton({ className = '' }) {
  return <div data-slot="skeleton" className={className} aria-hidden="true" />;
}

export const Dialog = DialogPrimitive.Root;
export const DialogClose = DialogPrimitive.Close;
export const DialogTitle = DialogPrimitive.Title;

export function DialogContent({ className = '', children, ...props }) {
  const [surface, setSurface] = useState(null);

  useGSAP(() => {
    if (!surface) return;
    const motion = gsap.matchMedia();
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from(surface, { opacity: 0, y: 8, scale: 0.99, duration: 0.2, ease: 'power2.out' });
    });
    return () => motion.revert();
  }, { scope: surface, dependencies: [surface], revertOnUpdate: true });

  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay data-slot="dialog-overlay" className="dialog-overlay" />
    <DialogPrimitive.Content
      ref={setSurface}
      data-slot="dialog-content"
      className={`dialog ${className}`}
      {...props}
    >{children}</DialogPrimitive.Content>
  </DialogPrimitive.Portal>;
}
