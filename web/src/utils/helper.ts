// Helper functions
export const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-PK', {
        style: 'currency',
        currency: 'PKR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(amount);
};

export const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-PK', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    });
};