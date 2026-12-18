import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../../services/api';
import { withProviders } from '../../test/utils';
import { UploadDialog } from './DocumentList';

const fileOf = (bytes: number, name = 'deed.pdf') => new File([new Uint8Array(bytes)], name, { type: 'application/pdf' });

describe('UploadDialog', () => {
  it('blocks files over 10 MB before uploading anything', () => {
    const post = vi.spyOn(api, 'post');
    withProviders(<UploadDialog target={{ entityType: 'FLAT', flatId: 'f1', flatNumber: 'A-101' }} onClose={() => {}} />, {
      permissions: { 'documents.upload': ['NONE'], 'documents.view': ['OWN_FLAT'] },
    });
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [fileOf(11 * 1024 * 1024)] } });
    expect(screen.getByText(/the limit is 10 MB/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
    expect(post).not.toHaveBeenCalled();
  });

  it('fills the title from the file name and offers only flat-appropriate sharing', () => {
    withProviders(<UploadDialog target={{ entityType: 'FLAT', flatId: 'f1', flatNumber: 'A-101' }} onClose={() => {}} />, {
      permissions: { 'documents.upload': ['NONE'], 'documents.view': ['OWN_FLAT'] },
    });
    fireEvent.change(document.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [fileOf(2048, 'Sale deed.pdf')] } });
    expect(screen.getByLabelText('Title')).toHaveValue('Sale deed');
    const options = [...(screen.getByLabelText('Who can see it') as HTMLSelectElement).options].map((o) => o.textContent);
    expect(options).not.toContain('All members');
    expect(screen.getByRole('button', { name: 'Upload' })).toBeEnabled();
  });
});
