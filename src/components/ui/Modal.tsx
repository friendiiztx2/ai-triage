'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  zIndex?: string;
  className?: string;
  headerClassName?: string;
  /** Let the user move the modal by dragging its header */
  draggable?: boolean;
}

const maxWidthMap = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
};

export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  children,
  maxWidth = 'md',
  zIndex = 'z-50',
  className = '',
  headerClassName = '',
  draggable = false,
}: ModalProps) {
  // Drag offset, back to the centre each time the modal opens
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    setOffset({ x: 0, y: 0 });
  }
  const startDrag = (e: React.MouseEvent) => {
    if (!draggable || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const startX = e.clientX - offset.x;
    const startY = e.clientY - offset.y;
    const move = (ev: MouseEvent) => setOffset({ x: ev.clientX - startX, y: ev.clientY - startY });
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndex} flex items-center justify-center p-4 bg-transparent select-none`}
      onMouseDown={(e) => {
        // mousedown, not click: a drag that ends over the backdrop must not close the modal
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`bg-white dark:bg-neutral-900 border border-neutral-200/90 dark:border-neutral-800 rounded-xl shadow-[0_25px_70px_-15px_rgba(0,0,0,0.35)] w-full max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden ${maxWidthMap[maxWidth]} ${className}`}
        style={draggable ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined}
      >
        {(title || icon) && (
          <div
            onMouseDown={startDrag}
            title={draggable ? 'ลากเพื่อย้ายหน้าต่าง' : undefined}
            className={`px-5 py-3.5 border-b border-neutral-100 dark:border-neutral-800 flex justify-between items-center shrink-0 bg-neutral-50/50 dark:bg-neutral-900/50 ${draggable ? 'cursor-move' : ''} ${headerClassName}`}
          >
            <div className="flex items-center gap-3">
              {icon && (
                <div className="p-1.5 rounded-lg bg-brand-50 dark:bg-brand-955/40 text-brand-600 dark:text-brand-400 shrink-0">
                  {icon}
                </div>
              )}
              <div>
                {title && (
                  <h3 className="font-bold text-neutral-800 dark:text-neutral-100 text-sm leading-tight">
                    {title}
                  </h3>
                )}
                {subtitle && (
                  <p className="text-neutral-500 dark:text-neutral-400 text-xs mt-0.5 leading-relaxed">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-1 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
