-- PrintSmart Arena P7: Raise Cloud / 4G storage bucket limit to 100 MB (104,857,600 bytes)
update storage.buckets
set file_size_limit = 104857600
where id = 'print-files';
